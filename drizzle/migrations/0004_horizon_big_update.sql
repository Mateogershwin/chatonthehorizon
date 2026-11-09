-- ===== Badges: Glome milestones =====
ALTER TABLE public.user_badges DROP CONSTRAINT user_badges_badge_check;
ALTER TABLE public.user_badges ADD CONSTRAINT user_badges_badge_check CHECK (badge = ANY (ARRAY['owner','coowner','devmode','bug','art','og','admin','dev','staff','plus','glome_master','glome_king']));

ALTER TABLE public.badge_submissions DROP CONSTRAINT badge_submissions_badge_check;
ALTER TABLE public.badge_submissions ADD CONSTRAINT badge_submissions_badge_check CHECK (badge = ANY (ARRAY['bug','art','dev','staff']));

-- ===== Profile customisation columns =====
ALTER TABLE public.profiles
  ADD COLUMN hidden_badges text[] NOT NULL DEFAULT '{}',
  ADD COLUMN card_material text,
  ADD COLUMN name_style text,
  ADD COLUMN connections jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_hidden_badges_check CHECK (coalesce(array_length(hidden_badges, 1), 0) <= 20);
ALTER TABLE public.profiles ADD CONSTRAINT profiles_connections_check CHECK (jsonb_typeof(connections) = 'object' AND pg_column_size(connections) < 6000);

-- ===== Shop: new kinds + exclusives =====
ALTER TABLE public.shop_items DROP CONSTRAINT shop_items_kind_check;
ALTER TABLE public.shop_items ADD CONSTRAINT shop_items_kind_check CHECK (kind = ANY (ARRAY['deco','fx','plate','frame','mat','name']));
ALTER TABLE public.shop_items ADD COLUMN exclusive boolean NOT NULL DEFAULT false;

UPDATE public.shop_items SET price = 1500, rarity = 'Legendary' WHERE id = 'deco:dark';

INSERT INTO public.shop_items (id, kind, price, rarity, exclusive) VALUES
  ('deco:crown','deco',0,'Exclusive',true),
  ('deco:halo','deco',0,'Exclusive',true),
  ('frame:eclipse','frame',0,'Exclusive',true),
  ('plate:sovereign','plate',0,'Exclusive',true),
  ('mat:cyber','mat',0,'Exclusive',true),
  ('name:sovereign','name',0,'Exclusive',true),
  ('deco:visor','deco',900,'Epic',false),
  ('deco:anime','deco',900,'Epic',false),
  ('deco:dragonbreath','deco',1500,'Legendary',false),
  ('deco:hk_horns','deco',900,'Epic',false),
  ('deco:hk_nail','deco',500,'Rare',false),
  ('deco:hk_grimm','deco',900,'Epic',false),
  ('deco:hk_lumafly','deco',500,'Rare',false),
  ('fx:hk_shade','fx',800,'Epic',false),
  ('fx:hk_soul','fx',400,'Rare',false),
  ('fx:hk_radiance','fx',1400,'Legendary',false),
  ('plate:hk_crest','plate',800,'Epic',false),
  ('deco:mn_goggles','deco',500,'Rare',false),
  ('deco:mn_cyclops','deco',500,'Rare',false),
  ('deco:mn_scarf','deco',900,'Epic',false),
  ('deco:mn_evil','deco',900,'Epic',false),
  ('deco:mn_kingbob','deco',1500,'Legendary',false),
  ('fx:mn_banana','fx',400,'Rare',false),
  ('fx:mn_fart','fx',400,'Rare',false),
  ('plate:mn_denim','plate',800,'Epic',false),
  ('deco:mk_mushroom','deco',500,'Rare',false),
  ('deco:mk_pipe','deco',900,'Epic',false),
  ('deco:mk_warpstar','deco',900,'Epic',false),
  ('deco:mk_metaknight','deco',1500,'Legendary',false),
  ('fx:mk_fireflower','fx',800,'Epic',false),
  ('fx:mk_star','fx',1400,'Legendary',false),
  ('fx:mk_vortex','fx',800,'Epic',false),
  ('plate:mk_dreamland','plate',800,'Epic',false),
  ('mat:glass','mat',800,'Rare',false),
  ('mat:obsidian','mat',1500,'Epic',false),
  ('mat:holo','mat',2500,'Legendary',false),
  ('name:neoncyan','name',400,'Rare',false),
  ('name:cyberpink','name',400,'Rare',false),
  ('name:sunsetgold','name',800,'Epic',false),
  ('name:darkmatter','name',800,'Epic',false),
  ('name:iridescent','name',1400,'Legendary',false),
  ('name:chrome','name',1400,'Legendary',false)
ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, price = EXCLUDED.price, rarity = EXCLUDED.rarity, exclusive = EXCLUDED.exclusive;

-- Owner-powered = owner role, co-owners, dev mode. Supreme = real owner or dev mode.
CREATE OR REPLACE FUNCTION public.is_supreme(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.is_true_owner(_user) OR EXISTS (
    SELECT 1 FROM public.user_badges WHERE user_id = _user AND badge = 'devmode' AND (expires_at IS NULL OR expires_at > now()))
$$;

CREATE OR REPLACE FUNCTION public.can_use_item(_user uuid, _item text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN si.id IS NULL THEN true
    WHEN si.exclusive THEN public.has_role(_user, 'owner') OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
    WHEN si.price = 0 THEN true
    ELSE public.has_role(_user, 'owner') OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
  END
  FROM (SELECT 1) one LEFT JOIN public.shop_items si ON si.id = _item
$$;

CREATE OR REPLACE FUNCTION public.buy_item(_item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p int; ex boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT price, exclusive INTO p, ex FROM public.shop_items WHERE id = _item;
  IF p IS NULL THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF ex THEN RAISE EXCEPTION 'That item is owner exclusive'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = auth.uid() AND item_id = _item) THEN RETURN; END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = auth.uid() AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;
  INSERT INTO public.user_items (user_id, item_id) VALUES (auth.uid(), _item);
END $$;

CREATE OR REPLACE FUNCTION public.validate_profile_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.decoration IS DISTINCT FROM OLD.decoration AND NEW.decoration IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'deco:' || NEW.decoration) THEN
    RAISE EXCEPTION 'You do not own that decoration yet';
  END IF;
  IF NEW.effect IS DISTINCT FROM OLD.effect AND NEW.effect IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'fx:' || NEW.effect) THEN
    RAISE EXCEPTION 'You do not own that profile effect yet';
  END IF;
  IF NEW.nameplate IS DISTINCT FROM OLD.nameplate AND NEW.nameplate IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'plate:' || NEW.nameplate) THEN
    RAISE EXCEPTION 'You do not own that nameplate yet';
  END IF;
  IF NEW.frame IS DISTINCT FROM OLD.frame AND NEW.frame IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'frame:' || NEW.frame) THEN
    RAISE EXCEPTION 'You do not own that profile frame yet';
  END IF;
  IF NEW.card_material IS DISTINCT FROM OLD.card_material AND NEW.card_material IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'mat:' || NEW.card_material) THEN
    RAISE EXCEPTION 'You do not own that card material yet';
  END IF;
  IF NEW.name_style IS DISTINCT FROM OLD.name_style AND NEW.name_style IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'name:' || NEW.name_style) THEN
    RAISE EXCEPTION 'You do not own that name style yet';
  END IF;
  IF NEW.server_tag_id IS DISTINCT FROM OLD.server_tag_id AND NEW.server_tag_id IS NOT NULL
     AND NOT public.is_server_member(NEW.server_tag_id, NEW.id) THEN
    RAISE EXCEPTION 'You can only wear tags from servers you are in';
  END IF;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END $$;

-- ===== Glome milestone badges =====
CREATE OR REPLACE FUNCTION public.award_glome_badges()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  BEGIN
    IF NEW.glomes >= 1000 THEN
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.user_id, 'glome_master') ON CONFLICT DO NOTHING;
    END IF;
    IF NEW.glomes >= 3000 THEN
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.user_id, 'glome_king') ON CONFLICT DO NOTHING;
    END IF;
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN NEW;
END $$;
CREATE TRIGGER wallets_award_badges AFTER INSERT OR UPDATE OF glomes ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.award_glome_badges();

INSERT INTO public.user_badges (user_id, badge) SELECT user_id, 'glome_master' FROM public.wallets WHERE glomes >= 1000 ON CONFLICT DO NOTHING;
INSERT INTO public.user_badges (user_id, badge) SELECT user_id, 'glome_king' FROM public.wallets WHERE glomes >= 3000 ON CONFLICT DO NOTHING;
INSERT INTO public.user_badges (user_id, badge) SELECT r.user_id, b FROM public.user_roles r, unnest(ARRAY['glome_master','glome_king']) b WHERE r.role = 'owner' ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE base text; uname text; dname text; make_owner boolean; b text;
BEGIN
  base := lower(regexp_replace(coalesce(NEW.raw_user_meta_data->>'username', split_part(coalesce(NEW.email, ''), '@', 1)), '[^a-zA-Z0-9_.]', '', 'g'));
  IF char_length(base) < 2 THEN base := 'user' || base; END IF;
  base := left(base, 24);
  uname := base;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = uname) LOOP
    uname := base || floor(random() * 9000 + 1000)::int::text;
  END LOOP;
  dname := left(coalesce(nullif(NEW.raw_user_meta_data->>'display_name', ''), nullif(NEW.raw_user_meta_data->>'full_name', ''), nullif(NEW.raw_user_meta_data->>'name', ''), uname), 32);
  make_owner := lower(coalesce(NEW.email, '')) = 'mateogershwin@gmail.com'
    OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner');
  INSERT INTO public.profiles (id, username, display_name, avatar_url, status, decoration, effect, nameplate, frame, server_tag_id)
  VALUES (NEW.id, uname, dname, NEW.raw_user_meta_data->>'avatar_url',
    CASE WHEN make_owner THEN 'Building Horizon ☀️' ELSE '' END,
    CASE WHEN make_owner THEN 'prime' ELSE NULL END,
    CASE WHEN make_owner THEN 'sunrise' ELSE NULL END,
    CASE WHEN make_owner THEN 'founder' ELSE NULL END,
    CASE WHEN make_owner THEN 'solar' ELSE NULL END,
    NULL);
  INSERT INTO public.wallets (user_id) VALUES (NEW.id);
  INSERT INTO public.server_members (server_id, user_id)
    SELECT id, NEW.id FROM public.servers WHERE is_official ON CONFLICT DO NOTHING;
  IF make_owner THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'owner'), (NEW.id, 'admin') ON CONFLICT DO NOTHING;
    FOREACH b IN ARRAY ARRAY['owner','bug','art','og','admin','dev','staff','plus','glome_master','glome_king'] LOOP
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.id, b) ON CONFLICT DO NOTHING;
    END LOOP;
    UPDATE public.servers SET owner_id = NEW.id WHERE is_official AND owner_id IS NULL;
    UPDATE public.profiles SET server_tag_id = '00000000-0000-0000-0000-000000000001' WHERE id = NEW.id;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
    IF (SELECT count(*) FROM public.profiles) <= 500 THEN
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.id, 'og') ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- ===== Access summary =====
CREATE OR REPLACE FUNCTION public.my_access()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT jsonb_build_object(
    'owner', public.has_role(auth.uid(), 'owner'),
    'trueOwner', public.is_true_owner(auth.uid()),
    'supreme', public.is_supreme(auth.uid()),
    'admin', public.has_role(auth.uid(), 'admin'),
    'mod', public.is_moderator(auth.uid()),
    'devmode', EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'devmode'),
    'coowner', EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'coowner'),
    'developer', EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'dev'),
    'staff', EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'staff'))
$$;

-- ===== Tiered admin powers =====
CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _badge = 'owner' THEN RAISE EXCEPTION 'The OWNER badge can''t be changed'; END IF;
  IF _badge NOT IN ('coowner','devmode','bug','art','og','admin','dev','staff','plus','glome_master','glome_king') THEN RAISE EXCEPTION 'Unknown badge'; END IF;
  IF _badge IN ('coowner','devmode') AND NOT public.is_supreme(auth.uid()) THEN
    RAISE EXCEPTION 'Only the owner and dev mode users can hand out CO-OWNER or Dev Mode';
  END IF;
  IF _badge = 'admin' AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'Only the owner, co-owners and dev mode users can hand out ADMIN';
  END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF NOT _grant AND public.is_true_owner(target) THEN RAISE EXCEPTION 'You can''t remove badges from the owner'; END IF;
  IF NOT _grant AND target = auth.uid() AND _badge IN ('admin','coowner','devmode') THEN
    RAISE EXCEPTION 'You can''t take away your own powers';
  END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge)
      ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_give_glomes(_username text, _amount integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE target uuid; cap int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  cap := CASE WHEN public.is_supreme(auth.uid()) THEN 100000 ELSE 1000 END;
  IF _amount < 1 OR _amount > cap THEN RAISE EXCEPTION 'You can give between 1 and % Glomes at a time', cap; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  UPDATE public.wallets SET glomes = glomes + _amount WHERE user_id = target;
END $$;

CREATE OR REPLACE FUNCTION public.admin_give_item(_username text, _item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE target uuid; sup boolean;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  sup := public.is_supreme(auth.uid());
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF _item = '*' THEN
    INSERT INTO public.user_items (user_id, item_id)
      SELECT target, id FROM public.shop_items WHERE sup OR NOT exclusive ON CONFLICT DO NOTHING;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.shop_items WHERE id = _item) THEN RAISE EXCEPTION 'Item not found'; END IF;
    IF NOT sup AND EXISTS (SELECT 1 FROM public.shop_items WHERE id = _item AND exclusive) THEN
      RAISE EXCEPTION 'Only the owner and dev mode users can give owner exclusives';
    END IF;
    INSERT INTO public.user_items (user_id, item_id) VALUES (target, _item) ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- ===== Badge applications (Developer + Staff join Bug Hunter + Artist) =====
CREATE OR REPLACE FUNCTION public.submit_badge_request(_badge text, _title text, _details text, _image_url text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF _badge NOT IN ('bug','art','dev','staff') THEN RAISE EXCEPTION 'That badge can''t be applied for'; END IF;
  IF char_length(trim(coalesce(_title,''))) < 3 THEN RAISE EXCEPTION 'Give it a title (at least 3 characters)'; END IF;
  IF _badge = 'bug' AND char_length(trim(coalesce(_details,''))) < 20 THEN RAISE EXCEPTION 'Describe the bug and how to make it happen (at least 20 characters)'; END IF;
  IF _badge IN ('dev','staff') AND char_length(trim(coalesce(_details,''))) < 40 THEN RAISE EXCEPTION 'Tell us a bit more (at least 40 characters)'; END IF;
  IF _badge = 'art' AND coalesce(_image_url,'') = '' THEN RAISE EXCEPTION 'Attach your artwork'; END IF;
  IF (SELECT count(*) FROM public.badge_submissions WHERE user_id = auth.uid() AND status = 'pending') >= 5 THEN
    RAISE EXCEPTION 'You already have 5 submissions waiting for review';
  END IF;
  INSERT INTO public.badge_submissions (user_id, badge, title, details, image_url)
  VALUES (auth.uid(), _badge, trim(_title), trim(coalesce(_details,'')), nullif(_image_url,''))
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

-- ===== Chat attachments =====
ALTER TABLE public.messages ADD COLUMN attachment_url text, ADD COLUMN attachment_name text, ADD COLUMN attachment_type text, ADD COLUMN attachment_size integer;
ALTER TABLE public.messages DROP CONSTRAINT messages_content_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_content_check CHECK (char_length(content) <= 2000 AND (char_length(content) >= 1 OR attachment_url IS NOT NULL));
ALTER TABLE public.messages ADD CONSTRAINT messages_attachment_check CHECK (
  attachment_url IS NULL OR (attachment_url LIKE '%/storage/v1/object/sign/media/%' AND char_length(coalesce(attachment_name,'')) <= 200 AND coalesce(attachment_size, 0) <= 26214400));

-- ===== Voice channels =====
ALTER TABLE public.channels ADD COLUMN kind text NOT NULL DEFAULT 'text';
ALTER TABLE public.channels ADD CONSTRAINT channels_kind_check CHECK (kind IN ('text','voice'));
INSERT INTO public.channels (server_id, name, position, kind)
  SELECT id, 'lounge', 100, 'voice' FROM public.servers WHERE is_official
  AND NOT EXISTS (SELECT 1 FROM public.channels c WHERE c.server_id = servers.id AND c.kind = 'voice');

-- ===== Bots: Pulse (polls) + GlomeBot =====
ALTER TABLE public.server_bots DROP CONSTRAINT server_bots_bot_id_check;
ALTER TABLE public.server_bots ADD CONSTRAINT server_bots_bot_id_check CHECK (bot_id = ANY (ARRAY['sunny','glimmer','sentinel','pulse','glomebot']));
ALTER TABLE public.messages DROP CONSTRAINT messages_bot_id_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_bot_id_check CHECK (bot_id IS NULL OR bot_id = ANY (ARRAY['sunny','glimmer','sentinel','pulse','glomebot']));

CREATE OR REPLACE FUNCTION public.set_server_bot(_server uuid, _bot text, _on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _bot NOT IN ('sunny','glimmer','sentinel','pulse','glomebot') THEN RAISE EXCEPTION 'Unknown bot'; END IF;
  IF NOT (public.is_server_owner(_server, auth.uid())
          OR public.has_role(auth.uid(), 'owner')
          OR (public.is_server_member(_server, auth.uid()) AND EXISTS (
                SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'dev'))) THEN
    RAISE EXCEPTION 'Only the server owner or a Current Developer can manage bots';
  END IF;
  IF _on THEN
    INSERT INTO public.server_bots (server_id, bot_id, added_by) VALUES (_server, _bot, auth.uid()) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.server_bots WHERE server_id = _server AND bot_id = _bot;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.bot_welcome()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ch uuid; sname text; dname text;
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = NEW.server_id AND bot_id = 'sunny') THEN
      SELECT id INTO ch FROM public.channels WHERE server_id = NEW.server_id AND kind = 'text' ORDER BY position, created_at LIMIT 1;
      SELECT name INTO sname FROM public.servers WHERE id = NEW.server_id;
      SELECT display_name INTO dname FROM public.profiles WHERE id = NEW.user_id;
      IF ch IS NOT NULL THEN
        PERFORM public.post_bot_message(ch, NEW.user_id, 'sunny', '🌅 Welcome to ' || sname || ', ' || coalesce(dname, 'friend') || '! Everyone say hi 👋');
      END IF;
    END IF;
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN NEW;
END $$;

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
        IF public.has_role(NEW.author_id, 'owner') THEN reply := '💰 ' || coalesce(me, 'You') || ' has ∞ Glomes';
        ELSE
          SELECT glomes INTO bal FROM public.wallets WHERE user_id = NEW.author_id;
          reply := '💰 ' || coalesce(me, 'You') || ' has ' || coalesce(bal, 0) || ' Glomes';
        END IF;
      ELSIF cmd = '!top' THEN
        SELECT '🏆 Richest in Horizon:' || string_agg(E'\n' || rn || '. ' || display_name || ' — ' || glomes, '' ORDER BY rn) INTO reply
        FROM (SELECT p.display_name, w.glomes, row_number() OVER (ORDER BY w.glomes DESC) rn
              FROM public.wallets w JOIN public.profiles p ON p.id = w.user_id
              WHERE NOT public.has_role(w.user_id, 'owner') ORDER BY w.glomes DESC LIMIT 5) t;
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

-- ===== Update log =====
CREATE TABLE public.changelogs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL CHECK (char_length(version) BETWEEN 1 AND 20),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 5000),
  highlights text[] NOT NULL DEFAULT '{}' CHECK (coalesce(array_length(highlights, 1), 0) <= 12),
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.changelogs TO authenticated;
GRANT ALL ON public.changelogs TO service_role;
ALTER TABLE public.changelogs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read the update log" ON public.changelogs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins publish updates" ON public.changelogs FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND author_id = auth.uid());
CREATE POLICY "Admins delete updates" ON public.changelogs FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.changelogs (version, title, body, highlights, author_id) VALUES
('v1.3', 'Discover, Boosts, Voice & a whole new look',
 'The biggest Horizon update yet. Find new servers, boost the ones you love, hop into voice and make your profile shine like never before.',
 ARRAY['🧭 Discover public servers from the compass on the left',
       '🚀 Server boosting with levels and perks',
       '🤖 Bots: Sunny, Glimmer, Sentinel, Pulse polls and GlomeBot',
       '🎙️ Voice channels and file attachments in chat',
       '🪟 3D tilt profile cards with Glass, Obsidian and Holo-Foil materials',
       '🔤 Neon and gradient name styles',
       '🔗 Connections: show your Roblox, Xbox, Chess.com and more',
       '🎮 24 new themed cosmetics: Hollow Knight, Minions, Mario & Kirby',
       '👑 Master and King of Glomes badges',
       '☀️ Golden Horizon Prime and Legendary Dark Matter'],
 (SELECT user_id FROM public.user_roles WHERE role = 'owner' LIMIT 1));