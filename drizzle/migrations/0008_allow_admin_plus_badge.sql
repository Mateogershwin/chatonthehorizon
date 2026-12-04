ALTER TABLE public.user_badges DROP CONSTRAINT user_badges_badge_check;

ALTER TABLE public.user_badges
ADD CONSTRAINT user_badges_badge_check
CHECK (badge = ANY (ARRAY[
  'owner', 'coowner', 'devmode', 'bug', 'art', 'og', 'admin', 'dev', 'staff',
  'plus', 'plus_admin', 'glome_master', 'glome_king', 'verified_blue', 'verified_gold'
]));