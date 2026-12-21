-- GlomeBot shows the owner: !top now includes the Horizon owner, ranked by their real Glomes
-- (with a 👑 by their name), and !glomes shows the owner's real balance instead of ∞.
-- Matches the Glome leaderboard on the Community page.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
-- This replaces public.bot_reply() with the same code as before apart from those two commands.

CREATE OR REPLACE FUNCTION public.bot_reply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE sid uuid; cmd text; arg text; reply text; bot text; n int; sname text; answers text[]; parts text[];
  i int; nums text[] := ARRAY['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣']; me text; target uuid; tname text; amt int; bal int;
BEGIN
  IF NEW.bot_id IS NOT NULL OR NEW.channel_id IS NULL OR left(NEW.content, 1) <> '!' THEN RETURN NEW; END IF;
  SELECT server_id INTO sid FROM public.channels WHERE id = NEW.channel_id;
  cmd := lower(split_part(trim(NEW.content), ' ', 1));
  arg := trim(substr(trim(NEW.content), char_length(split_part(trim(NEW.content), ' ', 1)) + 1));
  SELECT display_name INTO me FROM public.profiles WHERE id = NEW.author_id;

  BEGIN
    -- Glimmer: fun commands
    IF EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'glimmer') THEN
      bot := 'glimmer';
      IF cmd = '!help' THEN
        reply := '✨ Glimmer: !roll [sides] · !coin · !8ball <question> · !ping · !hug <name> · !server';
        IF EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'pulse') THEN
          reply := reply || E'\n📊 Pulse: !poll Question | Option 1 | Option 2 · !pick a, b, c';
        END IF;
        IF EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'glomebot') THEN
          reply := reply || E'\n💰 GlomeBot: !glomes · !top · !tip <username> <amount>';
        END IF;
      ELSIF cmd = '!ping' THEN reply := 'Pong! 🏓';
      ELSIF cmd = '!coin' THEN reply := CASE WHEN random() < 0.5 THEN '🪙 Heads!' ELSE '🪙 Tails!' END;
      ELSIF cmd = '!roll' THEN
        n := coalesce(nullif(left(regexp_replace(arg, '[^0-9]', '', 'g'), 6), '')::int, 6);
        n := least(greatest(n, 2), 100000);
        reply := '🎲 You rolled ' || (floor(random() * n) + 1)::int || ' (1-' || n || ')';
      ELSIF cmd = '!8ball' THEN
        answers := ARRAY['Yes, definitely ☀️','Ask again at sunrise 🌅','Without a doubt ✨','Hmm, not likely 🌙','The stars say yes ⭐','Better not tell you now 🔮','My sources say no ☁️','Signs point to yes 🧭'];
        reply := '🎱 ' || answers[floor(random() * array_length(answers, 1))::int + 1];
      ELSIF cmd = '!hug' THEN
        reply := '🤗 ' || coalesce(me, 'Someone') || ' hugs ' || coalesce(nullif(left(arg, 40), ''), 'everyone') || '!';
      ELSIF cmd = '!server' THEN
        SELECT name INTO sname FROM public.servers WHERE id = sid;
        reply := '📊 ' || sname || ': ' || (SELECT count(*) FROM public.server_members WHERE server_id = sid) || ' members · '
          || public.server_boost_count(sid) || ' boosts (level ' || public.server_boost_level(sid) || ')';
      END IF;
    END IF;

    -- Pulse: polls and random picks
    IF reply IS NULL AND EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'pulse') THEN
      bot := 'pulse';
      IF cmd = '!poll' THEN
        parts := array_remove(ARRAY(SELECT trim(x) FROM unnest(string_to_array(left(arg, 600), '|')) x), '');
        IF coalesce(array_length(parts, 1), 0) < 3 THEN
          reply := '📊 Make a poll like this: !poll Pizza or tacos? | Pizza | Tacos';
        ELSE
          reply := '📊 POLL by ' || coalesce(me, 'someone') || E'\n' || parts[1];
          FOR i IN 2 .. least(array_length(parts, 1), 10) LOOP
            reply := reply || E'\n' || nums[i - 1] || ' ' || parts[i];
          END LOOP;
          reply := reply || E'\nReply with the number to vote!';
        END IF;
      ELSIF cmd = '!pick' THEN
        parts := array_remove(ARRAY(SELECT trim(x) FROM unnest(string_to_array(left(arg, 600), ',')) x), '');
        IF coalesce(array_length(parts, 1), 0) < 2 THEN reply := '🎯 Give me choices like: !pick red, blue, green';
        ELSE reply := '🎯 I pick… ' || parts[floor(random() * array_length(parts, 1))::int + 1] || '!';
        END IF;
      ELSIF cmd = '!help' THEN
        reply := '📊 Pulse: !poll Question | Option 1 | Option 2 · !pick a, b, c';
      END IF;
    END IF;

    -- GlomeBot: balances, leaderboard, tips
    IF reply IS NULL AND EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'glomebot') THEN
      bot := 'glomebot';
      IF cmd = '!glomes' THEN
        SELECT glomes INTO bal FROM public.wallets WHERE user_id = NEW.author_id;
        reply := '💰 ' || coalesce(me, 'You') || ' has ' || coalesce(bal, 0) || ' Glomes';
      ELSIF cmd = '!top' THEN
        SELECT '🏆 Richest in Horizon:' || string_agg(E'\n' || rn || '. ' || display_name || crown || ' — ' || glomes, '' ORDER BY rn) INTO reply
        FROM (SELECT p.display_name, w.glomes,
                     CASE WHEN public.is_true_owner(w.user_id) THEN ' 👑' ELSE '' END AS crown,
                     row_number() OVER (ORDER BY w.glomes DESC, p.created_at) rn
              FROM public.wallets w JOIN public.profiles p ON p.id = w.user_id
              ORDER BY w.glomes DESC, p.created_at LIMIT 5) t;
      ELSIF cmd = '!tip' THEN
        tname := lower(trim(both '@ ' from split_part(arg, ' ', 1)));
        amt := coalesce(nullif(left(regexp_replace(split_part(arg, ' ', 2), '[^0-9]', '', 'g'), 6), '')::int, 0);
        SELECT id INTO target FROM public.profiles WHERE username = tname;
        IF target IS NULL OR amt < 1 OR amt > 1000 THEN
          reply := '💰 Tip like this: !tip username 50 (1 to 1000 Glomes)';
        ELSIF target = NEW.author_id THEN
          reply := '💰 You can''t tip yourself!';
        ELSE
          IF NOT public.has_role(NEW.author_id, 'owner') THEN
            UPDATE public.wallets SET glomes = glomes - amt WHERE user_id = NEW.author_id AND glomes >= amt;
            IF NOT FOUND THEN reply := '💰 Not enough Glomes for that tip.'; END IF;
          END IF;
          IF reply IS NULL THEN
            UPDATE public.wallets SET glomes = glomes + amt WHERE user_id = target;
            reply := '💸 ' || coalesce(me, 'Someone') || ' tipped @' || tname || ' ' || amt || ' Glomes!';
          END IF;
        END IF;
      ELSIF cmd = '!help' THEN
        reply := '💰 GlomeBot: !glomes · !top · !tip <username> <amount>';
      END IF;
    END IF;

    IF reply IS NOT NULL THEN PERFORM public.post_bot_message(NEW.channel_id, NEW.author_id, bot, reply); END IF;
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN NEW;
END $$;
