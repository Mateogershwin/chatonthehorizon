CREATE TABLE public.calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  started_by uuid NOT NULL,
  kind text NOT NULL DEFAULT 'voice',
  status text NOT NULL DEFAULT 'ringing',
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CONSTRAINT calls_kind_chk CHECK (kind IN ('voice','video')),
  CONSTRAINT calls_status_chk CHECK (status IN ('ringing','active','ended'))
);
CREATE INDEX calls_conv_idx ON public.calls(conversation_id, created_at DESC);

GRANT SELECT ON public.calls TO authenticated;
GRANT ALL ON public.calls TO service_role;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members see their calls" ON public.calls FOR SELECT TO authenticated
  USING (public.is_conversation_member(conversation_id, auth.uid()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.calls;

-- Start a call (or join the one already running in this conversation)
CREATE OR REPLACE FUNCTION public.start_call(_conv uuid, _kind text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_conversation_member(_conv, auth.uid()) THEN
    RAISE EXCEPTION 'You are not in this conversation';
  END IF;
  IF _kind NOT IN ('voice','video') THEN RAISE EXCEPTION 'Unknown call type'; END IF;
  -- tidy up calls that were abandoned
  UPDATE public.calls SET status = 'ended', ended_at = now()
   WHERE conversation_id = _conv AND status <> 'ended'
     AND ((status = 'ringing' AND created_at < now() - interval '2 minutes') OR created_at < now() - interval '8 hours');
  SELECT id INTO _id FROM public.calls WHERE conversation_id = _conv AND status <> 'ended' ORDER BY created_at DESC LIMIT 1;
  IF _id IS NOT NULL THEN RETURN _id; END IF;
  INSERT INTO public.calls(conversation_id, started_by, kind) VALUES (_conv, auth.uid(), _kind) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.mark_call_active(_call uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.calls c SET status = 'active'
   WHERE c.id = _call AND c.status = 'ringing'
     AND public.is_conversation_member(c.conversation_id, auth.uid());
END $$;

CREATE OR REPLACE FUNCTION public.end_call(_call uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.calls c SET status = 'ended', ended_at = now()
   WHERE c.id = _call AND c.status <> 'ended'
     AND public.is_conversation_member(c.conversation_id, auth.uid());
END $$;

REVOKE EXECUTE ON FUNCTION public.start_call(uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.mark_call_active(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.end_call(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.start_call(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_call_active(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_call(uuid) TO authenticated;

-- Rewrite the update log so it only lists things that are actually live
DELETE FROM public.changelogs;
INSERT INTO public.changelogs(version, title, body, highlights, author_id, created_at)
SELECT v, t, b, h, (SELECT id FROM auth.users WHERE lower(email) = 'mateogershwin@gmail.com' LIMIT 1), d::timestamptz
FROM (VALUES
 ('1.0', 'Horizon is live', 'The very first version of Horizon — a brand-new place to chat with friends.',
   ARRAY['Sign in with email or Google','Friends list with friend requests (send, accept, decline)','Direct messages and group chats — rename, add friends, leave','Create your own servers with text channels, or join with an invite code','Horizon HQ — the official community server','Online, Idle, Do Not Disturb and Invisible status','Profiles with avatar, banner, bio and custom status'], '2026-10-20 12:00+00'),
 ('1.1', 'Glomes & the Glome Shop', 'Horizon now has its own currency and a shop full of ways to make your profile yours.',
   ARRAY['Glomes currency with daily rewards on the Earn Glomes page','Glome Shop with avatar decorations, profile effects, nameplates and frames','Rarity tiers from Common up to Legendary','Gift cosmetics and Glomes to your friends','HorizonPLUS — £4 a month with exclusive perks','Live previews of every cosmetic before you buy'], '2026-10-25 12:00+00'),
 ('1.2', 'Badges worth earning', 'Badges now mean something — you earn them by actually doing things.',
   ARRAY['Earnable badges: OG Early Adopter, Horizon Artist, HorizonPLUS, Bug Hunter, Current Developer and Staff Member','Submit Bug Hunter and Artist requests for the team to review','Master of Glomes at 1,000 Glomes and King of Glomes at 3,000','Admin panel for the Horizon team','Phoenix decoration cleaned up (no more squawk box)'], '2026-11-01 12:00+00'),
 ('1.3', 'A whole new look', 'Profiles got a serious glow-up.',
   ARRAY['3D tilt profile cards with a light glare that follows your cursor','Card materials: Frosted Glass, Brushed Obsidian, Prismatic Holo-Foil and the owner-only Horizon Cyber-Glass','Name Styles — gradient and neon display names','New themed cosmetics: Hollow Knight, Minions, Mario & Kirby collections','Golden Horizon Prime with a sunrise that rises onto your avatar','Dark Matter is now Legendary with a swirling purple aura','You can now only delete your own messages','New golden sun tab icon'], '2026-11-08 12:00+00'),
 ('1.4', 'Voice & video calls', 'Call your friends straight from Horizon — one-on-one or with your whole group chat.',
   ARRAY['Voice calls in DMs and group chats','Video calls with camera on/off','Mute your mic and share your screen during a call','Incoming call ringing with Accept and Decline','Join a call that is already running in a group chat','This update log — see everything that has been released on Horizon'], '2026-11-11 16:00+00')
) AS x(v, t, b, h, d);