UPDATE modules
SET name        = 'Mbison HR & Attendance',
    tagline     = '5 Biometric Modes, Shifts, Leave & Payroll',
    description = 'Attendance via Android Face/PIN Kiosk, USB Fingerprint, ZKTeco/eSSL ADMS Cloud Push, Local PC Sync, or .dat/.csv import — with automated payroll & PDF payslips.',
    status      = 'live',
    app_url     = 'https://hr.mbisontechnologies.com',
    updated_at  = now()
WHERE slug = 'hr-payroll';