-- Watch & earn: the bot tutorial video ("How to Make a Bot & Join a Server", id v7) pays 150 Glomes, once per account.
-- Paid through the existing claim_reward function. Until this runs, the Earn page shows the video as "Soon".
-- Run once in the Supabase SQL Editor. Safe to run more than once.
INSERT INTO public.rewards (id, amount) VALUES ('v7', 150)
ON CONFLICT (id) DO NOTHING;
