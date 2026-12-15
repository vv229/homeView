-- Only needed if HomeView uses the dedicated game reader with column grants.
-- These permissions supplement tooltip-readonly-grants.sql; they do not modify game data.
GRANT SELECT (
  ScalingStatValue, spellcooldown_1, spellcategorycooldown_1,
  spellcooldown_2, spellcategorycooldown_2, spellcooldown_3, spellcategorycooldown_3,
  spellcooldown_4, spellcategorycooldown_4, spellcooldown_5, spellcategorycooldown_5
) ON acore_world.item_template TO 'homeview_game_ro'@'localhost';
