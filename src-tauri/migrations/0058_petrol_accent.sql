-- Petrol (stored as 'cyan') replaces red as the default accent: red also means
-- overdue, expense and delete. Businesses still on red move over once; red can
-- be picked again in Settings > Appearance.
--
-- PDFs keep their colour: a business with no PDF accent of its own was
-- inheriting red, so that is written down first.
--
-- A value change only, so SCHEMA_VERSION stays at 57 and existing backups
-- still restore.
UPDATE company_settings SET pdf_theme_color = 'red' WHERE pdf_theme_color IS NULL AND theme_color = 'red';
UPDATE company_settings SET theme_color = 'cyan' WHERE theme_color = 'red';
