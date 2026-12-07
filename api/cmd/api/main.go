package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"golang.org/x/crypto/bcrypt"

	"github.com/bhavikachhabra/mbison-hub-api/migrations"
)

type SiteConfig struct {
	CompanyName    string `json:"company_name"`
	ShortName      string `json:"short_name"`
	Tagline        string `json:"tagline"`
	SupportPhone   string `json:"support_phone"`
	WhatsAppNumber string `json:"whatsapp_number"`
	SupportEmail   string `json:"support_email"`
	Address        string `json:"address"`
}

type ModuleRow struct {
	Slug         string  `json:"slug"`
	Name         string  `json:"name"`
	Tagline      string  `json:"tagline"`
	Description  string  `json:"description"`
	Status       string  `json:"status"`
	AppURL       *string `json:"app_url,omitempty"`
	DisplayOrder int     `json:"display_order"`
}

type InquiryRow struct {
	ID                uuid.UUID  `json:"id"`
	Name              string     `json:"name"`
	Phone             string     `json:"phone"`
	Email             *string    `json:"email,omitempty"`
	CompanyName       *string    `json:"company_name,omitempty"`
	ModuleSlug        string     `json:"module_slug"`
	RequestType       string     `json:"request_type"`
	Requirements      string     `json:"requirements"`
	PreferredCallTime *string    `json:"preferred_call_time,omitempty"`
	Status            string     `json:"status"`
	AdminNotes        string     `json:"admin_notes"`
	ContactedAt       *time.Time `json:"contacted_at,omitempty"`
	SourceURL         *string    `json:"source_url,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

type App struct {
	db               *pgxpool.Pool
	log              *slog.Logger
	site             SiteConfig
	mrStoreAppURL    string
	jwtSecret        []byte
	maxAdminSessions int
}

type adminClaims struct {
	AdminID  string `json:"admin_id"`
	Username string `json:"username"`
	jwt.RegisteredClaims
}

type ctxKey string

const adminCtxKey ctxKey = "hub_admin"

func main() {
	_ = godotenv.Load()
	log := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))

	dsn := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dsn == "" {
		log.Error("DATABASE_URL is required")
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		log.Error("connect postgres failed", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Error("ping postgres failed", "err", err)
		os.Exit(1)
	}

	if err := runMigrations(ctx, pool, log); err != nil {
		log.Error("auto migration failed", "err", err)
		os.Exit(1)
	}

	if err := bootstrapAdmin(ctx, pool); err != nil {
		log.Error("bootstrap admin failed", "err", err)
		os.Exit(1)
	}

	secret := strings.TrimSpace(os.Getenv("HUB_JWT_SECRET"))
	if secret == "" {
		secret = "dev-mbison-hub-secret-change-me"
	}

	maxSess := 2
	if rawMax := strings.TrimSpace(os.Getenv("HUB_MAX_ADMIN_SESSIONS")); rawMax != "" {
		if n, err := strconv.Atoi(rawMax); err == nil && n > 0 {
			maxSess = n
		}
	}

	app := &App{
		db:               pool,
		log:              log,
		mrStoreAppURL:    strings.TrimSpace(os.Getenv("MR_STORE_APP_URL")),
		jwtSecret:        []byte(secret),
		maxAdminSessions: maxSess,
		site: SiteConfig{
			CompanyName:    envOr("SITE_COMPANY_NAME", "MBison Technologies"),
			ShortName:      envOr("SITE_SHORT_NAME", "MBison"),
			Tagline:        envOr("SITE_TAGLINE", "Practical Business Software & Custom Automation"),
			SupportPhone:   envOr("SITE_SUPPORT_PHONE", ""),
			WhatsAppNumber: envOr("SITE_WHATSAPP_NUMBER", ""),
			SupportEmail:   envOr("SITE_SUPPORT_EMAIL", ""),
			Address:        envOr("SITE_ADDRESS", "India"),
		},
	}

	globalLimiter := newIPRateLimiter(120, time.Minute)
	inquiryLimiter := newIPRateLimiter(10, 10*time.Minute)
	loginLimiter := newIPRateLimiter(8, 10*time.Minute)

	r := chi.NewRouter()
	r.Use(middleware.RealIP) // must come BEFORE rate-limit middleware
	r.Use(middleware.Recoverer)
	r.Use(corsMiddleware(envOr("CORS_ORIGINS", "*")))

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"success": true, "status": "ok"})
	})

	r.Route("/api/v1", func(r chi.Router) {
		r.Use(globalLimiter.Middleware("RATE_LIMITED", "too many requests; slow down"))

		r.Get("/public/bootstrap", app.handlePublicBootstrap)

		r.With(inquiryLimiter.Middleware("RATE_LIMITED", "too many requests; wait a few minutes")).
			Post("/public/inquiries", app.handleCreateInquiry)

		r.With(loginLimiter.Middleware("RATE_LIMITED", "too many login attempts; wait 10 minutes")).
			Post("/admin/login", app.handleAdminLogin)

		r.Group(func(r chi.Router) {
			r.Use(app.requireAdmin)
			r.Get("/admin/me", app.handleAdminMe)
			r.Post("/admin/logout", app.handleAdminLogout)
			r.Get("/admin/inquiries", app.handleListInquiries)
			r.Patch("/admin/inquiries/{id}", app.handleUpdateInquiry)
			r.Get("/admin/modules", app.handleListModulesAdmin)
			r.Patch("/admin/modules/{slug}", app.handleUpdateModule)
		})
	})

	addr := envOr("HTTP_ADDR", ":8082")
	srv := &http.Server{
		Addr:              addr,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Info("mbison-hub-api listening", "addr", addr, "company", app.site.CompanyName, "max_admin_sessions", app.maxAdminSessions)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("http server failed", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}

func runMigrations(ctx context.Context, pool *pgxpool.Pool, log *slog.Logger) error {
	if _, err := pool.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version    TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`); err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}

	files, err := fs.Glob(migrations.FS, "*.up.sql")
	if err != nil {
		return fmt.Errorf("glob migrations: %w", err)
	}
	sort.Strings(files)

	for _, name := range files {
		var already bool
		if err := pool.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = $1)
		`, name).Scan(&already); err != nil {
			return fmt.Errorf("check migration %s: %w", name, err)
		}
		if already {
			continue
		}

		raw, err := fs.ReadFile(migrations.FS, name)
		if err != nil {
			return fmt.Errorf("read migration %s: %w", name, err)
		}

		tx, err := pool.Begin(ctx)
		if err != nil {
			return fmt.Errorf("begin tx %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, string(raw)); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("exec migration %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO schema_migrations (version) VALUES ($1)
		`, name); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("record migration %s: %w", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit migration %s: %w", name, err)
		}
		log.Info("applied migration", "version", name)
	}
	return nil
}

func bootstrapAdmin(ctx context.Context, pool *pgxpool.Pool) error {
	username := strings.TrimSpace(os.Getenv("HUB_ADMIN_USERNAME"))
	password := os.Getenv("HUB_ADMIN_PASSWORD")
	if username == "" || password == "" {
		return nil
	}
	fullName := envOr("HUB_ADMIN_FULL_NAME", "MBison Admin")
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_, err = pool.Exec(ctx, `
		INSERT INTO hub_admins (username, full_name, password_hash)
		VALUES ($1, $2, $3)
		ON CONFLICT (username) DO NOTHING
	`, username, fullName, string(hash))
	return err
}

func (a *App) handlePublicBootstrap(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `
		SELECT slug, name, tagline, description, status, app_url, display_order
		FROM modules
		WHERE status <> 'hidden'
		ORDER BY display_order ASC, name ASC
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to load modules")
		return
	}
	defer rows.Close()

	mods := []ModuleRow{}
	for rows.Next() {
		var m ModuleRow
		if err := rows.Scan(&m.Slug, &m.Name, &m.Tagline, &m.Description, &m.Status, &m.AppURL, &m.DisplayOrder); err != nil {
			writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to scan modules")
			return
		}
		if m.Slug == "mr-store-manager" && a.mrStoreAppURL != "" {
			u := a.mrStoreAppURL
			m.AppURL = &u
		}
		mods = append(mods, m)
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"data": map[string]any{
			"site":    a.site,
			"modules": mods,
		},
	})
}

func (a *App) handleCreateInquiry(w http.ResponseWriter, r *http.Request) {
	ip := clientIP(r)

	var req struct {
		Name              string `json:"name"`
		Phone             string `json:"phone"`
		Email             string `json:"email"`
		CompanyName       string `json:"company_name"`
		ModuleSlug        string `json:"module_slug"`
		RequestType       string `json:"request_type"`
		Requirements      string `json:"requirements"`
		PreferredCallTime string `json:"preferred_call_time"`
		SourceURL         string `json:"source_url"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024)).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "INVALID_BODY", "invalid JSON")
		return
	}

	name := strings.TrimSpace(req.Name)
	phone := strings.TrimSpace(req.Phone)
	if len(name) < 2 || len(name) > 150 {
		writeErr(w, http.StatusBadRequest, "INVALID_NAME", "please enter your name")
		return
	}
	if len(phone) < 7 || len(phone) > 30 {
		writeErr(w, http.StatusBadRequest, "INVALID_PHONE", "please enter a valid phone / WhatsApp number")
		return
	}

	reqType := strings.TrimSpace(req.RequestType)
	switch reqType {
	case "demo", "custom_software", "pricing", "callback", "support":
	default:
		reqType = "demo"
	}

	modSlug := strings.TrimSpace(req.ModuleSlug)
	if modSlug == "" {
		modSlug = "custom-software"
	}

	var id uuid.UUID
	err := a.db.QueryRow(r.Context(), `
		INSERT INTO inquiries (
			name, phone, email, company_name, module_slug, request_type,
			requirements, preferred_call_time, source_url, ip_address
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
		RETURNING id
	`,
		name, phone, nullIfEmpty(req.Email), nullIfEmpty(req.CompanyName),
		modSlug, reqType, strings.TrimSpace(req.Requirements),
		nullIfEmpty(req.PreferredCallTime), nullIfEmpty(req.SourceURL), validIPPtr(ip),
	).Scan(&id)
	if err != nil {
		a.log.Error("insert inquiry failed", "err", err)
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "could not save your request")
		return
	}

	a.log.Info("new inquiry received", "id", id, "name", name, "phone", phone, "module", modSlug, "type", reqType)
	writeJSON(w, http.StatusCreated, map[string]any{
		"success": true,
		"data": map[string]any{
			"id":        id,
			"submitted": true,
		},
	})
}

func (a *App) handleAdminLogin(w http.ResponseWriter, r *http.Request) {
	ip := clientIP(r)

	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8*1024)).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "INVALID_BODY", "invalid JSON")
		return
	}

	tx, err := a.db.Begin(r.Context())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "login failed")
		return
	}
	defer tx.Rollback(r.Context())

	var (
		id             uuid.UUID
		username       string
		fullName       string
		hash           string
		active         bool
		failedAttempts int
		lockedUntil    *time.Time
	)
	err = tx.QueryRow(r.Context(), `
		SELECT id, username, full_name, password_hash, is_active, failed_login_attempts, locked_until
		FROM hub_admins
		WHERE username = $1
		FOR UPDATE
	`, strings.TrimSpace(req.Username)).Scan(
		&id, &username, &fullName, &hash, &active, &failedAttempts, &lockedUntil,
	)
	if errors.Is(err, pgx.ErrNoRows) || !active {
		writeErr(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "invalid username or password")
		return
	}
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "login failed")
		return
	}

	now := time.Now().UTC()
	if lockedUntil != nil && now.Before(*lockedUntil) {
		writeErr(w, http.StatusTooManyRequests, "ACCOUNT_LOCKED", "too many failed attempts; try again in 15 minutes")
		return
	}

	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)) != nil {
		nextFails := failedAttempts + 1
		var nextLock *time.Time
		if nextFails >= 5 {
			t := now.Add(15 * time.Minute)
			nextLock = &t
		}
		_, _ = tx.Exec(r.Context(), `
			UPDATE hub_admins
			SET failed_login_attempts = $2,
			    locked_until = $3
			WHERE id = $1
		`, id, nextFails, nextLock)
		_ = tx.Commit(r.Context())
		writeErr(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "invalid username or password")
		return
	}

	// Enforce max concurrent admin sessions (evict oldest beyond limit)
	rows, err := tx.Query(r.Context(), `
		SELECT id
		FROM hub_admin_sessions
		WHERE admin_id = $1
		  AND revoked_at IS NULL
		  AND expires_at > now()
		ORDER BY created_at DESC
	`, id)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "session check failed")
		return
	}
	keep := a.maxAdminSessions - 1
	seen := 0
	var evictIDs []uuid.UUID
	for rows.Next() {
		var sid uuid.UUID
		if err := rows.Scan(&sid); err != nil {
			rows.Close()
			writeErr(w, http.StatusInternalServerError, "DB_ERROR", "session scan failed")
			return
		}
		seen++
		if seen > keep {
			evictIDs = append(evictIDs, sid)
		}
	}
	rows.Close()

	if len(evictIDs) > 0 {
		if _, err := tx.Exec(r.Context(), `
			UPDATE hub_admin_sessions
			SET revoked_at = now()
			WHERE id = ANY($1::uuid[]) AND revoked_at IS NULL
		`, evictIDs); err != nil {
			writeErr(w, http.StatusInternalServerError, "DB_ERROR", "session eviction failed")
			return
		}
	}

	jti := uuid.New()
	exp := now.Add(12 * time.Hour)
	if _, err := tx.Exec(r.Context(), `
		INSERT INTO hub_admin_sessions (admin_id, jti, expires_at, ip_address, user_agent)
		VALUES ($1, $2, $3, $4, $5)
	`, id, jti, exp, validIPPtr(ip), nullIfEmpty(r.UserAgent())); err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "could not create session")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		UPDATE hub_admins
		SET failed_login_attempts = 0,
		    locked_until = NULL,
		    last_login = now()
		WHERE id = $1
	`, id); err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "login update failed")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "login commit failed")
		return
	}

	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, adminClaims{
		AdminID:  id.String(),
		Username: username,
		RegisteredClaims: jwt.RegisteredClaims{
			ID:        jti.String(),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(exp),
		},
	})
	signed, err := tok.SignedString(a.jwtSecret)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "TOKEN_ERROR", "could not sign token")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"data": map[string]any{
			"token": signed,
			"admin": map[string]any{
				"id":        id,
				"username":  username,
				"full_name": fullName,
			},
		},
	})
}

func (a *App) requireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hdr := r.Header.Get("Authorization")
		if !strings.HasPrefix(hdr, "Bearer ") {
			writeErr(w, http.StatusUnauthorized, "UNAUTHORIZED", "missing bearer token")
			return
		}
		raw := strings.TrimSpace(strings.TrimPrefix(hdr, "Bearer "))
		var claims adminClaims
		parsed, err := jwt.ParseWithClaims(raw, &claims, func(t *jwt.Token) (any, error) {
			if t.Method.Alg() != jwt.SigningMethodHS256.Alg() {
				return nil, errors.New("unexpected signing method")
			}
			return a.jwtSecret, nil
		})
		if err != nil || !parsed.Valid {
			writeErr(w, http.StatusUnauthorized, "UNAUTHORIZED", "invalid or expired token")
			return
		}

		jti, err := uuid.Parse(claims.ID)
		if err != nil {
			writeErr(w, http.StatusUnauthorized, "UNAUTHORIZED", "invalid session token")
			return
		}

		var active bool
		if err := a.db.QueryRow(r.Context(), `
			SELECT EXISTS (
				SELECT 1
				FROM hub_admin_sessions s
				JOIN hub_admins a ON a.id = s.admin_id
				WHERE s.jti = $1
				  AND s.revoked_at IS NULL
				  AND s.expires_at > now()
				  AND a.is_active = true
			)
		`, jti).Scan(&active); err != nil || !active {
			writeErr(w, http.StatusUnauthorized, "SESSION_REVOKED", "session expired or signed in on another device")
			return
		}

		ctx := context.WithValue(r.Context(), adminCtxKey, &claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (a *App) handleAdminLogout(w http.ResponseWriter, r *http.Request) {
	claims, _ := r.Context().Value(adminCtxKey).(*adminClaims)
	if claims != nil {
		if jti, err := uuid.Parse(claims.ID); err == nil {
			_, _ = a.db.Exec(r.Context(), `
				UPDATE hub_admin_sessions
				SET revoked_at = now()
				WHERE jti = $1 AND revoked_at IS NULL
			`, jti)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "data": map[string]any{"logged_out": true}})
}

func (a *App) handleAdminMe(w http.ResponseWriter, r *http.Request) {
	claims, _ := r.Context().Value(adminCtxKey).(*adminClaims)
	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"data": map[string]any{
			"id":       claims.AdminID,
			"username": claims.Username,
		},
	})
}

func (a *App) handleListInquiries(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	module := strings.TrimSpace(r.URL.Query().Get("module_slug"))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	where := []string{"1=1"}
	args := []any{}
	idx := 1

	if status != "" && status != "all" {
		where = append(where, "status = $"+itoa(idx))
		args = append(args, status)
		idx++
	}
	if module != "" && module != "all" {
		where = append(where, "module_slug = $"+itoa(idx))
		args = append(args, module)
		idx++
	}
	if q != "" {
		where = append(where, "(name ILIKE $"+itoa(idx)+" OR phone ILIKE $"+itoa(idx)+" OR COALESCE(company_name,'') ILIKE $"+itoa(idx)+" OR requirements ILIKE $"+itoa(idx)+")")
		args = append(args, "%"+q+"%")
		idx++
	}

	sql := `
		SELECT id, name, phone, email, company_name, module_slug, request_type,
		       requirements, preferred_call_time, status, admin_notes,
		       contacted_at, source_url, created_at, updated_at
		FROM inquiries
		WHERE ` + strings.Join(where, " AND ") + `
		ORDER BY created_at DESC
		LIMIT 200
	`
	rows, err := a.db.Query(r.Context(), sql, args...)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to list inquiries")
		return
	}
	defer rows.Close()

	out := []InquiryRow{}
	for rows.Next() {
		var row InquiryRow
		if err := rows.Scan(
			&row.ID, &row.Name, &row.Phone, &row.Email, &row.CompanyName,
			&row.ModuleSlug, &row.RequestType, &row.Requirements, &row.PreferredCallTime,
			&row.Status, &row.AdminNotes, &row.ContactedAt, &row.SourceURL,
			&row.CreatedAt, &row.UpdatedAt,
		); err != nil {
			writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to scan inquiry")
			return
		}
		out = append(out, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "data": out})
}

func (a *App) handleUpdateInquiry(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "INVALID_ID", "invalid inquiry id")
		return
	}
	var req struct {
		Status     *string `json:"status"`
		AdminNotes *string `json:"admin_notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "INVALID_BODY", "invalid JSON")
		return
	}

	if req.Status != nil {
		switch *req.Status {
		case "new", "contacted", "in_progress", "converted", "closed":
		default:
			writeErr(w, http.StatusBadRequest, "INVALID_STATUS", "invalid status")
			return
		}
	}

	var row InquiryRow
	err = a.db.QueryRow(r.Context(), `
		UPDATE inquiries
		SET status      = COALESCE($2, status),
		    admin_notes = COALESCE($3, admin_notes),
		    contacted_at = CASE
		        WHEN $2 IS NOT NULL AND $2 <> 'new' AND contacted_at IS NULL THEN now()
		        ELSE contacted_at
		    END
		WHERE id = $1
		RETURNING id, name, phone, email, company_name, module_slug, request_type,
		          requirements, preferred_call_time, status, admin_notes,
		          contacted_at, source_url, created_at, updated_at
	`, id, req.Status, req.AdminNotes).Scan(
		&row.ID, &row.Name, &row.Phone, &row.Email, &row.CompanyName,
		&row.ModuleSlug, &row.RequestType, &row.Requirements, &row.PreferredCallTime,
		&row.Status, &row.AdminNotes, &row.ContactedAt, &row.SourceURL,
		&row.CreatedAt, &row.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		writeErr(w, http.StatusNotFound, "NOT_FOUND", "inquiry not found")
		return
	}
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to update inquiry")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "data": row})
}

func (a *App) handleListModulesAdmin(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `
		SELECT slug, name, tagline, description, status, app_url, display_order
		FROM modules
		ORDER BY display_order ASC, name ASC
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to load modules")
		return
	}
	defer rows.Close()

	mods := []ModuleRow{}
	for rows.Next() {
		var m ModuleRow
		if err := rows.Scan(&m.Slug, &m.Name, &m.Tagline, &m.Description, &m.Status, &m.AppURL, &m.DisplayOrder); err != nil {
			writeErr(w, http.StatusInternalServerError, "DB_ERROR", "scan failed")
			return
		}
		mods = append(mods, m)
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "data": mods})
}

func (a *App) handleUpdateModule(w http.ResponseWriter, r *http.Request) {
	slug := strings.TrimSpace(chi.URLParam(r, "slug"))
	var req struct {
		Name         *string `json:"name"`
		Tagline      *string `json:"tagline"`
		Description  *string `json:"description"`
		Status       *string `json:"status"`
		AppURL       *string `json:"app_url"`
		DisplayOrder *int    `json:"display_order"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "INVALID_BODY", "invalid JSON")
		return
	}
	if req.Status != nil {
		switch *req.Status {
		case "live", "beta", "coming_soon", "hidden":
		default:
			writeErr(w, http.StatusBadRequest, "INVALID_STATUS", "invalid module status")
			return
		}
	}

	var m ModuleRow
	err := a.db.QueryRow(r.Context(), `
		UPDATE modules
		SET name          = COALESCE($2, name),
		    tagline       = COALESCE($3, tagline),
		    description   = COALESCE($4, description),
		    status        = COALESCE($5, status),
		    app_url       = COALESCE($6, app_url),
		    display_order = COALESCE($7, display_order)
		WHERE slug = $1
		RETURNING slug, name, tagline, description, status, app_url, display_order
	`, slug, req.Name, req.Tagline, req.Description, req.Status, req.AppURL, req.DisplayOrder).Scan(
		&m.Slug, &m.Name, &m.Tagline, &m.Description, &m.Status, &m.AppURL, &m.DisplayOrder,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		writeErr(w, http.StatusNotFound, "NOT_FOUND", "module not found")
		return
	}
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "DB_ERROR", "failed to update module")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "data": m})
}

func envOr(key, fallback string) string {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	return v
}

func nullIfEmpty(s string) *string {
	t := strings.TrimSpace(s)
	if t == "" {
		return nil
	}
	return &t
}

func validIPPtr(ip string) *string {
	if net.ParseIP(ip) == nil {
		return nil
	}
	return &ip
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return host
	}
	return r.RemoteAddr
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b [12]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	return string(b[i:])
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeErr(w http.ResponseWriter, status int, code, msg string) {
	writeJSON(w, status, map[string]any{
		"success": false,
		"error": map[string]string{
			"code":    code,
			"message": msg,
		},
	})
}

func corsMiddleware(origins string) func(http.Handler) http.Handler {
	allowed := map[string]bool{}
	allowAll := strings.TrimSpace(origins) == "*"
	for _, o := range strings.Split(origins, ",") {
		if t := strings.TrimSpace(o); t != "" {
			allowed[t] = true
		}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if allowAll {
				w.Header().Set("Access-Control-Allow-Origin", "*")
			} else if origin != "" && allowed[origin] {
				w.Header().Set("Access-Control-Allow-Origin", origin)
			}
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

type ipRateLimiter struct {
	mu     sync.Mutex
	limit  int
	window time.Duration
	hits   map[string][]time.Time
}

func newIPRateLimiter(limit int, window time.Duration) *ipRateLimiter {
	l := &ipRateLimiter{
		limit:  limit,
		window: window,
		hits:   make(map[string][]time.Time),
	}

	// Background sweeper: evict IPs with no hits inside the current window,
	// and trim stale timestamps from the rest so the map stays bounded.
	go func() {
		ticker := time.NewTicker(window)
		defer ticker.Stop()
		for range ticker.C {
			cutoff := time.Now().Add(-window)
			l.mu.Lock()
			for ip, list := range l.hits {
				kept := list[:0]
				for _, ts := range list {
					if ts.After(cutoff) {
						kept = append(kept, ts)
					}
				}
				if len(kept) == 0 {
					delete(l.hits, ip)
				} else {
					l.hits[ip] = kept
				}
			}
			l.mu.Unlock()
		}
	}()

	return l
}

func (l *ipRateLimiter) Allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	cutoff := now.Add(-l.window)
	prev := l.hits[ip]
	kept := prev[:0]
	for _, ts := range prev {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= l.limit {
		l.hits[ip] = kept
		return false
	}
	l.hits[ip] = append(kept, now)
	return true
}

// Middleware wraps an http.Handler and enforces the limiter's policy per client IP.
// Returns a 429 with Retry-After and the standard error envelope on rejection.
func (l *ipRateLimiter) Middleware(code, msg string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !l.Allow(clientIP(r)) {
				w.Header().Set("Retry-After", strconv.Itoa(int(l.window.Seconds())))
				writeErr(w, http.StatusTooManyRequests, code, msg)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
