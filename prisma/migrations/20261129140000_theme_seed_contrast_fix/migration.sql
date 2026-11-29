-- Raise Cloud Sky / Aqua Mist primary contrast so white button text clears the
-- critical threshold (≥3:1). Does not change the active theme selection.
-- Idempotent: updates only the known system theme UUIDs.

UPDATE "platform_themes"
SET
  "colors" = jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set("colors", '{primary}', '"#347eba"'),
          '{primaryHover}',
          '"#2f6fa3"'
        ),
        '{focusRing}',
        '"#347eba"'
      ),
      '{sidebarAccentForeground}',
      '"#2f6fa3"'
    ),
    '{accentStrong}',
    '"#2f6fa3"'
  ),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "id" = 'a1000000-0000-4000-8000-000000000002'
  AND "name" = 'Cloud Sky';

UPDATE "platform_themes"
SET
  "colors" = jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set("colors", '{primary}', '"#32837d"'),
          '{primaryHover}',
          '"#2a6f6a"'
        ),
        '{focusRing}',
        '"#32837d"'
      ),
      '{sidebarAccentForeground}',
      '"#2a6f6a"'
    ),
    '{accentStrong}',
    '"#2a6f6a"'
  ),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "id" = 'a1000000-0000-4000-8000-000000000004'
  AND "name" = 'Aqua Mist';
