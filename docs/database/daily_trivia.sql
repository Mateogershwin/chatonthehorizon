-- Horizon: daily trivia in servers.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once.
--
-- Adds:
--   * Server settings > Trivia: the owner (or anyone with Manage Server) turns on a daily trivia question
--     and picks which text channel it goes in.
--   * Once a day (UTC) the "Daily Trivia" bot posts a multiple-choice question in that channel. It's posted
--     the first time any member opens the server that day, so nothing needs to run on a timer.
--   * Every member gets one guess. The right answer and how everyone answered only show after you guess
--     (or once the question closes 24 hours later).
--   * Your first right answer of the day, in any server, pays 15 Glomes (only after the Earn page SQL,
--     even_more_glome_rewards.sql, has been run; before that, trivia still works but pays nothing).
--   * Each server gets the 80 questions in its own order, and the answers are shuffled every time.
--   * The answers stay in the database. The browser never gets the right answer before you guess.

-- ============ BOT NAME ============
-- Trivia questions are bot messages with bot_id = 'trivia'.
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_bot_id_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_bot_id_check CHECK (
  bot_id IS NULL
  OR bot_id = ANY (ARRAY['sunny','glimmer','sentinel','pulse','glomebot','trivia'])
  OR bot_id ~ '^custom:[0-9a-f-]{36}$'
) NOT VALID;

-- ============ SETTINGS (one per server) ============
CREATE TABLE IF NOT EXISTS public.server_daily_trivia (
  server_id uuid PRIMARY KEY REFERENCES public.servers(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.server_daily_trivia FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.server_daily_trivia TO authenticated;
GRANT ALL ON public.server_daily_trivia TO service_role;
ALTER TABLE public.server_daily_trivia ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members see trivia settings" ON public.server_daily_trivia;
CREATE POLICY "Members see trivia settings" ON public.server_daily_trivia FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())));

DROP POLICY IF EXISTS "Server managers turn on trivia" ON public.server_daily_trivia;
CREATE POLICY "Server managers turn on trivia" ON public.server_daily_trivia FOR INSERT TO authenticated
  WITH CHECK (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

DROP POLICY IF EXISTS "Server managers change trivia" ON public.server_daily_trivia;
CREATE POLICY "Server managers change trivia" ON public.server_daily_trivia FOR UPDATE TO authenticated
  USING (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'))
  WITH CHECK (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

DROP POLICY IF EXISTS "Server managers remove trivia" ON public.server_daily_trivia;
CREATE POLICY "Server managers remove trivia" ON public.server_daily_trivia FOR DELETE TO authenticated
  USING (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

-- The channel must be a text channel in the same server.
CREATE OR REPLACE FUNCTION public.server_daily_trivia_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.channels c
    WHERE c.id = NEW.channel_id AND c.server_id = NEW.server_id AND coalesce(c.kind, 'text') = 'text'
  ) THEN
    RAISE EXCEPTION 'Pick a text channel in this server';
  END IF;
  NEW.updated_by := coalesce(auth.uid(), NEW.updated_by);
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_daily_trivia_check ON public.server_daily_trivia;
CREATE TRIGGER server_daily_trivia_check BEFORE INSERT OR UPDATE ON public.server_daily_trivia
  FOR EACH ROW EXECUTE FUNCTION public.server_daily_trivia_check();

-- ============ QUESTIONS ============
-- General knowledge, 4 answers each; `answer` is the index of the right one (0 = first).
CREATE OR REPLACE FUNCTION public.server_trivia_bank()
RETURNS TABLE (n int, question text, options text[], answer int)
LANGUAGE sql IMMUTABLE AS $$
  SELECT * FROM (VALUES
    (0, 'Which planet is known as the Red Planet?', ARRAY['Venus', 'Mars', 'Jupiter', 'Mercury'], 1),
    (1, 'How many legs does a spider have?', ARRAY['6', '8', '10', '12'], 1),
    (2, 'What is the largest ocean on Earth?', ARRAY['Atlantic', 'Indian', 'Pacific', 'Arctic'], 2),
    (3, 'Which gas do plants take in from the air to make food?', ARRAY['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], 2),
    (4, 'How many continents are there?', ARRAY['5', '6', '7', '8'], 2),
    (5, 'What is the fastest land animal?', ARRAY['Cheetah', 'Lion', 'Horse', 'Greyhound'], 0),
    (6, 'What is the capital city of Japan?', ARRAY['Kyoto', 'Osaka', 'Tokyo', 'Seoul'], 2),
    (7, 'Which is the smallest planet in our solar system?', ARRAY['Mercury', 'Mars', 'Earth', 'Venus'], 0),
    (8, 'How many sides does a hexagon have?', ARRAY['5', '6', '7', '8'], 1),
    (9, 'What is H₂O better known as?', ARRAY['Salt', 'Water', 'Hydrogen', 'Air'], 1),
    (10, 'What is the largest animal that has ever lived?', ARRAY['African elephant', 'Blue whale', 'Giraffe', 'T. rex'], 1),
    (11, 'What colour do you get by mixing blue and yellow?', ARRAY['Green', 'Purple', 'Orange', 'Brown'], 0),
    (12, 'How many minutes are in a day?', ARRAY['1,440', '1,240', '2,400', '3,600'], 0),
    (13, 'Which country gave the Statue of Liberty to the USA?', ARRAY['United Kingdom', 'Spain', 'France', 'Italy'], 2),
    (14, 'What is the hardest natural material?', ARRAY['Gold', 'Iron', 'Diamond', 'Quartz'], 2),
    (15, 'What is the tallest mountain above sea level?', ARRAY['K2', 'Kilimanjaro', 'Mount Everest', 'Mont Blanc'], 2),
    (16, 'Which instrument usually has 88 keys?', ARRAY['Guitar', 'Piano', 'Violin', 'Harp'], 1),
    (17, 'How many players does a soccer team have on the pitch at once?', ARRAY['9', '10', '11', '12'], 2),
    (18, 'What is the closest star to Earth?', ARRAY['Sirius', 'The Sun', 'Polaris', 'Alpha Centauri'], 1),
    (19, 'Which bird can''t fly and lives in Antarctica?', ARRAY['Penguin', 'Puffin', 'Ostrich', 'Albatross'], 0),
    (20, 'Which river flows through Egypt?', ARRAY['Amazon', 'Danube', 'Nile', 'Mississippi'], 2),
    (21, 'In which country are the pyramids of Giza?', ARRAY['Mexico', 'Egypt', 'Peru', 'Greece'], 1),
    (22, 'How many bones are in an adult human body?', ARRAY['106', '206', '306', '186'], 1),
    (23, 'Which planet is famous for its big, bright rings?', ARRAY['Saturn', 'Neptune', 'Mars', 'Earth'], 0),
    (24, 'What do bees make?', ARRAY['Honey', 'Silk', 'Butter', 'Sugar'], 0),
    (25, 'What is frozen water called?', ARRAY['Steam', 'Ice', 'Fog', 'Dew'], 1),
    (26, 'How many hours are in a week?', ARRAY['148', '168', '178', '188'], 1),
    (27, 'Which language has the most native speakers?', ARRAY['English', 'Spanish', 'Mandarin Chinese', 'Hindi'], 2),
    (28, 'What is the capital city of Australia?', ARRAY['Sydney', 'Melbourne', 'Canberra', 'Perth'], 2),
    (29, 'Which shape has exactly three sides?', ARRAY['Square', 'Triangle', 'Circle', 'Pentagon'], 1),
    (30, 'What is the main ingredient in guacamole?', ARRAY['Tomato', 'Avocado', 'Peas', 'Cucumber'], 1),
    (31, 'Which organ pumps blood around your body?', ARRAY['Lungs', 'Liver', 'Heart', 'Brain'], 2),
    (32, 'How many strings does a standard guitar have?', ARRAY['4', '5', '6', '7'], 2),
    (33, 'At what temperature does water boil at sea level?', ARRAY['90 °C', '100 °C', '110 °C', '120 °C'], 1),
    (34, 'Which is the biggest hot desert in the world?', ARRAY['Gobi', 'Sahara', 'Kalahari', 'Atacama'], 1),
    (35, 'Which metal is a liquid at room temperature?', ARRAY['Mercury', 'Iron', 'Silver', 'Tin'], 0),
    (36, 'How many days are in a leap year?', ARRAY['364', '365', '366', '367'], 2),
    (37, 'What is a baby kangaroo called?', ARRAY['Cub', 'Joey', 'Kit', 'Calf'], 1),
    (38, 'What is the chemical symbol for gold?', ARRAY['Ag', 'Au', 'Gd', 'Go'], 1),
    (39, 'Which planet is closest to the Sun?', ARRAY['Venus', 'Earth', 'Mercury', 'Mars'], 2),
    (40, 'Who painted the Mona Lisa?', ARRAY['Vincent van Gogh', 'Pablo Picasso', 'Leonardo da Vinci', 'Michelangelo'], 2),
    (41, 'How many colours are in a rainbow?', ARRAY['5', '6', '7', '8'], 2),
    (42, 'What is the largest planet in our solar system?', ARRAY['Saturn', 'Jupiter', 'Neptune', 'Earth'], 1),
    (43, 'Which animal is often called the "King of the Jungle"?', ARRAY['Tiger', 'Lion', 'Gorilla', 'Elephant'], 1),
    (44, 'What is the square root of 81?', ARRAY['7', '8', '9', '10'], 2),
    (45, 'What is the capital city of Canada?', ARRAY['Toronto', 'Vancouver', 'Ottawa', 'Montreal'], 2),
    (46, 'Which sea creature has eight arms?', ARRAY['Octopus', 'Starfish', 'Crab', 'Jellyfish'], 0),
    (47, 'How many zeros are in one million?', ARRAY['5', '6', '7', '9'], 1),
    (48, 'What do caterpillars turn into?', ARRAY['Beetles', 'Butterflies or moths', 'Bees', 'Spiders'], 1),
    (49, 'Which continent is the Sahara Desert on?', ARRAY['Asia', 'Africa', 'Australia', 'South America'], 1),
    (50, 'What is 12 × 12?', ARRAY['124', '144', '154', '132'], 1),
    (51, 'Which gas do people need to breathe in to live?', ARRAY['Carbon dioxide', 'Oxygen', 'Helium', 'Hydrogen'], 1),
    (52, 'Which country has a maple leaf on its flag?', ARRAY['Canada', 'Sweden', 'Norway', 'United States'], 0),
    (53, 'How many teeth does an adult usually have (wisdom teeth included)?', ARRAY['28', '30', '32', '36'], 2),
    (54, 'What is the largest country in the world by area?', ARRAY['Canada', 'China', 'United States', 'Russia'], 3),
    (55, 'What force pulls things down towards the ground?', ARRAY['Magnetism', 'Friction', 'Gravity', 'Inertia'], 2),
    (56, 'In which sport do you score a touchdown?', ARRAY['Basketball', 'American football', 'Tennis', 'Golf'], 1),
    (57, 'Which is the only even prime number?', ARRAY['1', '2', '4', '9'], 1),
    (58, 'How many weeks are in a year?', ARRAY['48', '50', '52', '54'], 2),
    (59, 'What is the capital city of Italy?', ARRAY['Milan', 'Rome', 'Venice', 'Naples'], 1),
    (60, 'Which blood cells help fight germs?', ARRAY['Red blood cells', 'White blood cells', 'Platelets', 'Plasma'], 1),
    (61, 'Which ocean lies between Europe and North America?', ARRAY['Pacific', 'Indian', 'Atlantic', 'Arctic'], 2),
    (62, 'What is a word that reads the same backwards, like "level", called?', ARRAY['Synonym', 'Palindrome', 'Acronym', 'Homophone'], 1),
    (63, 'How many players does a basketball team have on the court at once?', ARRAY['4', '5', '6', '7'], 1),
    (64, 'Which planet spins tipped over on its side?', ARRAY['Uranus', 'Venus', 'Mars', 'Neptune'], 0),
    (65, 'What is the longest bone in the human body?', ARRAY['Femur (thigh bone)', 'Spine', 'Skull', 'Humerus'], 0),
    (66, 'At what Fahrenheit temperature does water freeze?', ARRAY['0 °F', '32 °F', '100 °F', '212 °F'], 1),
    (67, 'Which tool measures temperature?', ARRAY['Barometer', 'Thermometer', 'Compass', 'Ruler'], 1),
    (68, 'How many sides does an octagon have?', ARRAY['6', '7', '8', '10'], 2),
    (69, 'Which animal has black and white stripes and lives in Africa?', ARRAY['Zebra', 'Panda', 'Skunk', 'Tapir'], 0),
    (70, 'What is the name of the galaxy we live in?', ARRAY['Andromeda', 'The Milky Way', 'Whirlpool', 'Sombrero'], 1),
    (71, 'What do you call a scientist who studies rocks?', ARRAY['Biologist', 'Geologist', 'Astronomer', 'Chemist'], 1),
    (72, 'How many years are in a century?', ARRAY['10', '50', '100', '1,000'], 2),
    (73, 'Which fruit is dried to make raisins?', ARRAY['Plums', 'Grapes', 'Cherries', 'Figs'], 1),
    (74, 'Which part of a plant soaks up water from the soil?', ARRAY['Leaves', 'Flowers', 'Roots', 'Stem'], 2),
    (75, 'Which famous ship sank on its first voyage in 1912?', ARRAY['Titanic', 'Mayflower', 'Lusitania', 'Endeavour'], 0),
    (76, 'How many hearts does an octopus have?', ARRAY['1', '2', '3', '4'], 2),
    (77, 'Which is the biggest moon in our solar system?', ARRAY['Our Moon', 'Titan', 'Ganymede', 'Europa'], 2),
    (78, 'What is the capital city of Spain?', ARRAY['Barcelona', 'Madrid', 'Seville', 'Lisbon'], 1),
    (79, 'What do you call animals that eat only plants?', ARRAY['Carnivores', 'Herbivores', 'Omnivores', 'Insectivores'], 1)

  ) AS t(n, question, options, answer);
$$;
REVOKE ALL ON FUNCTION public.server_trivia_bank() FROM PUBLIC, anon, authenticated;

-- ============ POSTED QUESTIONS AND ANSWERS ============
-- Nobody reads these tables directly (they hold the right answer); the functions below do.
CREATE TABLE IF NOT EXISTS public.daily_trivia_posts (
  message_id uuid PRIMARY KEY REFERENCES public.messages(id) ON DELETE CASCADE,
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  day date NOT NULL,
  question_n int NOT NULL,
  options text[] NOT NULL,
  answer smallint NOT NULL,
  closes_at timestamptz NOT NULL,
  UNIQUE (server_id, day)
);
REVOKE ALL ON public.daily_trivia_posts FROM anon, authenticated;
GRANT ALL ON public.daily_trivia_posts TO service_role;
ALTER TABLE public.daily_trivia_posts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.daily_trivia_answers (
  message_id uuid NOT NULL REFERENCES public.daily_trivia_posts(message_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  choice smallint NOT NULL CHECK (choice BETWEEN 0 AND 3),
  correct boolean NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
REVOKE ALL ON public.daily_trivia_answers FROM anon, authenticated;
GRANT ALL ON public.daily_trivia_answers TO service_role;
ALTER TABLE public.daily_trivia_answers ENABLE ROW LEVEL SECURITY;

-- ============ POST TODAY'S QUESTION ============
-- Any member can call this. It posts today's question if trivia is on and it hasn't been posted yet,
-- and returns the question's message id (or null when trivia is off).
CREATE OR REPLACE FUNCTION public.post_daily_trivia(_server uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); s public.server_daily_trivia%ROWTYPE; today date := (now() AT TIME ZONE 'utc')::date;
  existing uuid; k int; idx int; q record; shuffled text[]; new_answer int; author uuid; mid uuid := gen_random_uuid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  IF NOT public.is_server_member(_server, me) THEN RAISE EXCEPTION 'You are not a member of this server'; END IF;
  SELECT * INTO s FROM public.server_daily_trivia WHERE server_id = _server;
  IF NOT FOUND OR NOT s.enabled THEN RETURN NULL; END IF;

  -- One question per server per day, even if lots of people open the server at the same moment.
  PERFORM pg_advisory_xact_lock(hashtext('daily-trivia:' || _server::text || ':' || today::text));
  SELECT message_id INTO existing FROM public.daily_trivia_posts WHERE server_id = _server AND day = today;
  IF FOUND THEN RETURN existing; END IF;

  -- Each server walks through every question in its own order before any repeats.
  SELECT count(*)::int INTO k FROM public.server_trivia_bank();
  idx := ((((today - date '2026-01-01') + abs(hashtext(_server::text) % k)) % k) + k) % k;
  SELECT * INTO q FROM public.server_trivia_bank() b WHERE b.n = idx;

  -- Shuffle the answers so the right one isn't always in the same spot.
  SELECT array_agg(o ORDER BY r), array_position(array_agg(i::int ORDER BY r), q.answer + 1) - 1
    INTO shuffled, new_answer
    FROM (SELECT o, i, random() AS r FROM unnest(q.options) WITH ORDINALITY AS u(o, i)) x;

  SELECT owner_id INTO author FROM public.servers WHERE id = _server;
  author := coalesce(author, me);

  PERFORM set_config('horizon.bot', '1', true);
  INSERT INTO public.messages (id, channel_id, author_id, content, bot_id, attachment_type, created_at)
    VALUES (mid, s.channel_id, author, q.question, 'trivia', 'trivia', clock_timestamp());
  PERFORM set_config('horizon.bot', '', true);

  INSERT INTO public.daily_trivia_posts (message_id, server_id, channel_id, day, question_n, options, answer, closes_at)
    VALUES (mid, _server, s.channel_id, today, idx, shuffled, new_answer, now() + interval '24 hours');
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.post_daily_trivia(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_daily_trivia(uuid) TO authenticated;

-- ============ WHAT A QUESTION LOOKS LIKE TO YOU ============
-- The right answer and the answer counts only come back once you've guessed or the question has closed.
CREATE OR REPLACE FUNCTION public.daily_trivia_state(_messages uuid[])
RETURNS TABLE (message_id uuid, options text[], closes_at timestamptz, my_choice smallint,
               answer smallint, counts int[], answered int, right_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  RETURN QUERY
  SELECT p.message_id, p.options, p.closes_at, a.choice,
    CASE WHEN a.choice IS NOT NULL OR p.closes_at <= now() THEN p.answer END,
    CASE WHEN a.choice IS NOT NULL OR p.closes_at <= now() THEN ARRAY(
      SELECT (SELECT count(*)::int FROM public.daily_trivia_answers x WHERE x.message_id = p.message_id AND x.choice = g)
      FROM generate_series(0, array_length(p.options, 1) - 1) g ORDER BY g) END,
    (SELECT count(*)::int FROM public.daily_trivia_answers x WHERE x.message_id = p.message_id),
    CASE WHEN a.choice IS NOT NULL OR p.closes_at <= now() THEN
      (SELECT count(*)::int FROM public.daily_trivia_answers x WHERE x.message_id = p.message_id AND x.correct) END
  FROM public.daily_trivia_posts p
  LEFT JOIN public.daily_trivia_answers a ON a.message_id = p.message_id AND a.user_id = me
  WHERE p.message_id = ANY (coalesce(_messages, '{}'::uuid[]))
    AND public.can_access_channel(p.channel_id, me);
END $$;
REVOKE ALL ON FUNCTION public.daily_trivia_state(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.daily_trivia_state(uuid[]) TO authenticated;

-- ============ ANSWER ============
CREATE OR REPLACE FUNCTION public.answer_daily_trivia(_message uuid, _choice int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); p public.daily_trivia_posts%ROWTYPE; is_right boolean; paid int := 0; got int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO p FROM public.daily_trivia_posts WHERE message_id = _message;
  IF NOT FOUND OR NOT public.can_access_channel(p.channel_id, me) THEN RAISE EXCEPTION 'That question no longer exists'; END IF;
  IF p.closes_at <= now() THEN RAISE EXCEPTION 'This question has closed'; END IF;
  IF _choice IS NULL OR _choice < 0 OR _choice >= array_length(p.options, 1) THEN RAISE EXCEPTION 'Pick an answer'; END IF;
  is_right := _choice = p.answer;
  BEGIN
    INSERT INTO public.daily_trivia_answers (message_id, user_id, choice, correct) VALUES (_message, me, _choice, is_right);
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'You already answered this one';
  END;

  -- 15 Glomes for your first right answer of the day, in any server. Needs the Earn page SQL.
  IF is_right THEN
    BEGIN
      IF NOT public.earn_suspended(me) THEN
        INSERT INTO public.daily_rewards (user_id, kind, amount) VALUES (me, 'server_trivia', 15)
          ON CONFLICT DO NOTHING RETURNING amount INTO got;
        IF got IS NOT NULL THEN
          PERFORM public.earn_pay(me, got);
          paid := got;
        END IF;
      END IF;
    EXCEPTION WHEN undefined_table OR undefined_function THEN
      paid := 0;
    END;
  END IF;
  RETURN jsonb_build_object('correct', is_right, 'answer', p.answer, 'glomes', paid);
END $$;
REVOKE ALL ON FUNCTION public.answer_daily_trivia(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_daily_trivia(uuid, int) TO authenticated;

-- Tell the app about the new tables and functions right away.
NOTIFY pgrst, 'reload schema';
