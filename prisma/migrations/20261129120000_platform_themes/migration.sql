-- Platform-wide visual themes and singleton active-theme setting.
-- Seeded idempotently by fixed UUIDs. Active theme stays Evergreen & Ivory.

CREATE TABLE "platform_themes" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "colors" JSONB NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "platform_themes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "platform_themes_name_key" ON "platform_themes"("name");

CREATE TABLE "platform_settings" (
    "id" VARCHAR(32) NOT NULL,
    "active_theme_id" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by_user_id" UUID,
    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_settings_id_global_check" CHECK ("id" = 'global')
);

CREATE UNIQUE INDEX "platform_settings_active_theme_id_key" ON "platform_settings"("active_theme_id");

ALTER TABLE "platform_settings"
  ADD CONSTRAINT "platform_settings_active_theme_id_fkey"
  FOREIGN KEY ("active_theme_id") REFERENCES "platform_themes"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "platform_settings"
  ADD CONSTRAINT "platform_settings_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Evergreen & Ivory (current production palette) — active by default
INSERT INTO "platform_themes" ("id", "name", "description", "colors", "is_system", "created_at", "updated_at")
VALUES (
  'a1000000-0000-4000-8000-000000000001',
  'Evergreen & Ivory',
  'The original HomelyBlock calm premium palette.',
  '{
    "primary":"#244c3a",
    "primaryHover":"#1b3c2c",
    "primaryLight":"#dce8de",
    "primaryForeground":"#ffffff",
    "accentStrong":"#37634e",
    "background":"#f7f6f0",
    "surface":"#ffffff",
    "surfaceMuted":"#f0f1ec",
    "tableHeader":"#f0f1ec",
    "text":"#303b35",
    "textSecondary":"#5c675e",
    "border":"#e5e7e1",
    "sidebar":"#ffffff",
    "sidebarForeground":"#303b35",
    "sidebarAccent":"#dce8de",
    "sidebarAccentForeground":"#244c3a",
    "topNav":"#ffffff",
    "topNavText":"#303b35",
    "inputBackground":"#ffffff",
    "inputBorder":"#e5e7e1",
    "focusRing":"#244c3a",
    "success":"#1f6b3a",
    "warning":"#8a5a12",
    "danger":"#9f2d2d",
    "info":"#3d5563"
  }'::jsonb,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "platform_themes" ("id", "name", "description", "colors", "is_system", "created_at", "updated_at")
VALUES (
  'a1000000-0000-4000-8000-000000000002',
  'Cloud Sky',
  'Soft sky blues with cool ivory surfaces.',
  '{
    "primary":"#4B9DD8",
    "primaryHover":"#347EBA",
    "primaryLight":"#EAF5FC",
    "primaryForeground":"#ffffff",
    "accentStrong":"#2F6FA3",
    "background":"#F5F8FB",
    "surface":"#FFFFFF",
    "surfaceMuted":"#EAF0F6",
    "tableHeader":"#EAF0F6",
    "text":"#283747",
    "textSecondary":"#69798B",
    "border":"#DCE5ED",
    "sidebar":"#FFFFFF",
    "sidebarForeground":"#283747",
    "sidebarAccent":"#EAF5FC",
    "sidebarAccentForeground":"#347EBA",
    "topNav":"#FFFFFF",
    "topNavText":"#283747",
    "inputBackground":"#FFFFFF",
    "inputBorder":"#DCE5ED",
    "focusRing":"#4B9DD8",
    "success":"#1f6b3a",
    "warning":"#8a5a12",
    "danger":"#9f2d2d",
    "info":"#3d5563"
  }'::jsonb,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "platform_themes" ("id", "name", "description", "colors", "is_system", "created_at", "updated_at")
VALUES (
  'a1000000-0000-4000-8000-000000000003',
  'Slate & Sky',
  'Muted slate primaries with cool grey canvases.',
  '{
    "primary":"#54738F",
    "primaryHover":"#3D5C78",
    "primaryLight":"#DDE8F1",
    "primaryForeground":"#ffffff",
    "accentStrong":"#3D5C78",
    "background":"#F1F4F7",
    "surface":"#FFFFFF",
    "surfaceMuted":"#E6EBF0",
    "tableHeader":"#E6EBF0",
    "text":"#273746",
    "textSecondary":"#6C7A89",
    "border":"#D8E0E8",
    "sidebar":"#FFFFFF",
    "sidebarForeground":"#273746",
    "sidebarAccent":"#DDE8F1",
    "sidebarAccentForeground":"#3D5C78",
    "topNav":"#FFFFFF",
    "topNavText":"#273746",
    "inputBackground":"#FFFFFF",
    "inputBorder":"#D8E0E8",
    "focusRing":"#54738F",
    "success":"#1f6b3a",
    "warning":"#8a5a12",
    "danger":"#9f2d2d",
    "info":"#3d5563"
  }'::jsonb,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "platform_themes" ("id", "name", "description", "colors", "is_system", "created_at", "updated_at")
VALUES (
  'a1000000-0000-4000-8000-000000000004',
  'Aqua Mist',
  'Calm aqua greens with misty surfaces.',
  '{
    "primary":"#42A6A0",
    "primaryHover":"#32837D",
    "primaryLight":"#E3F4F1",
    "primaryForeground":"#ffffff",
    "accentStrong":"#2A6F6A",
    "background":"#F4F9F8",
    "surface":"#FFFFFF",
    "surfaceMuted":"#E8F2F0",
    "tableHeader":"#E8F2F0",
    "text":"#2C4546",
    "textSecondary":"#708483",
    "border":"#DCE9E7",
    "sidebar":"#FFFFFF",
    "sidebarForeground":"#2C4546",
    "sidebarAccent":"#E3F4F1",
    "sidebarAccentForeground":"#32837D",
    "topNav":"#FFFFFF",
    "topNavText":"#2C4546",
    "inputBackground":"#FFFFFF",
    "inputBorder":"#DCE9E7",
    "focusRing":"#42A6A0",
    "success":"#1f6b3a",
    "warning":"#8a5a12",
    "danger":"#9f2d2d",
    "info":"#3d5563"
  }'::jsonb,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;

-- Singleton active setting — Evergreen & Ivory. Do not overwrite if already set.
INSERT INTO "platform_settings" ("id", "active_theme_id", "updated_at", "updated_by_user_id")
VALUES (
  'global',
  'a1000000-0000-4000-8000-000000000001',
  CURRENT_TIMESTAMP,
  NULL
)
ON CONFLICT ("id") DO NOTHING;
