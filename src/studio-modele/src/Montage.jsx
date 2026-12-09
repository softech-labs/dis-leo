import { AbsoluteFill, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { createTikTokStyleCaptions } from '@remotion/captions';

const INTRO = 2.2, FIN = 2.4;
export const dureeTotale = (p, fps) => Math.round((INTRO + p.segments.reduce((s, [a, b]) => s + (b - a), 0) + FIN) * fps);
const police = '"Inter", "Segoe UI", system-ui, sans-serif';

// La vidéo : au premier plan, entière ; derrière, la même vidéo floutée qui remplit l'écran (pas de bandes noires).
const Plan = ({ video, debut, fin, zoom }) => {
  const f = useCurrentFrame(), { fps, durationInFrames } = useVideoConfig();
  const echelle = interpolate(f, [0, durationInFrames], zoom ? [1, 1.06] : [1.04, 1], { extrapolateRight: 'clamp' });
  const entree = interpolate(f, [0, 6], [1.08, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const props = { src: staticFile(video), trimBefore: Math.round(debut * fps), trimAfter: Math.round(fin * fps) };
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0d0c', overflow: 'hidden' }}>
      <OffthreadVideo {...props} muted style={{ position: 'absolute', left: 0, top: 0, width: '25%', height: '25%', objectFit: 'cover', filter: 'blur(9px) brightness(.55)', transform: 'scale(4.8)', transformOrigin: '0 0', marginLeft: '-2.5%', marginTop: '-2.5%' }} />
      <OffthreadVideo {...props} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${echelle * entree})` }} />
    </AbsoluteFill>
  );
};

// Sous-titres façon TikTok : le mot prononcé s'allume.
const SousTitres = ({ pages, debut, couleur }) => {
  const f = useCurrentFrame(), { fps, width } = useVideoConfig();
  const ms = debut * 1000 + (f / fps) * 1000;
  const page = pages.find(p => ms >= p.startMs && ms < p.startMs + p.durationMs);
  if (!page) return null;
  const pop = spring({ frame: Math.round(((ms - page.startMs) / 1000) * fps), fps, config: { damping: 14, stiffness: 180 } });
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: '22%' }}>
      <div style={{ maxWidth: width * 0.86, textAlign: 'center', fontFamily: police, fontWeight: 900, fontSize: width * 0.068, lineHeight: 1.15, color: 'white', textShadow: '0 4px 18px rgba(0,0,0,.55)', transform: `scale(${0.9 + pop * 0.1})`, WebkitTextStroke: `${width * 0.004}px rgba(0,0,0,.35)` }}>
        {page.tokens.map((t, i) => {
          const actif = ms >= t.fromMs && ms < t.toMs;
          return <span key={i} style={{ color: actif ? 'white' : 'rgba(255,255,255,.92)', background: actif ? couleur : 'transparent', borderRadius: 12, padding: '0 .12em', transition: 'none' }}>{t.text}</span>;
        })}
      </div>
    </AbsoluteFill>
  );
};

const Titre = ({ titre, sousTitre, video, debut, couleur }) => {
  const f = useCurrentFrame(), { fps, width, durationInFrames } = useVideoConfig();
  const mots = titre.split(/\s+/);
  const sortie = interpolate(f, [durationInFrames - 8, durationInFrames], [1, 0], { extrapolateLeft: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0d0c' }}>
      <OffthreadVideo src={staticFile(video)} muted trimBefore={Math.round(debut * fps)} style={{ position: 'absolute', left: 0, top: 0, width: '25%', height: '25%', objectFit: 'cover', filter: 'blur(7px) brightness(.45)', transform: 'scale(4.6)', transformOrigin: '0 0', marginLeft: '-1.5%', marginTop: '-1.5%' }} />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: width * 0.08, opacity: sortie }}>
        <div style={{ fontFamily: police, fontWeight: 900, fontSize: width * 0.105, lineHeight: 1.02, color: 'white', textAlign: 'center', letterSpacing: '-0.02em' }}>
          {mots.map((m, i) => {
            const s = spring({ frame: f - i * 4, fps, config: { damping: 13, stiffness: 160 } });
            return <span key={i} style={{ display: 'inline-block', marginRight: '.25em', opacity: s, transform: `translateY(${(1 - s) * 60}px)` }}>{m}</span>;
          })}
        </div>
        {sousTitre ? <div style={{ marginTop: width * 0.04, fontFamily: police, fontWeight: 600, fontSize: width * 0.04, color: 'rgba(255,255,255,.85)', opacity: interpolate(f, [12, 24], [0, 1], { extrapolateRight: 'clamp', extrapolateLeft: 'clamp' }) }}>{sousTitre}</div> : null}
        <div style={{ marginTop: width * 0.05, height: 8, borderRadius: 8, background: couleur, width: interpolate(f, [8, 30], [0, width * 0.22], { extrapolateRight: 'clamp', extrapolateLeft: 'clamp', easing: Easing.out(Easing.cubic) }) }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Fin = ({ fin, couleur }) => {
  const f = useCurrentFrame(), { fps, width } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 15 } });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, ${couleur}, #0b0d0c 70%)`, justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ fontFamily: police, fontWeight: 900, fontSize: width * 0.085, color: 'white', textAlign: 'center', padding: width * 0.08, transform: `scale(${0.85 + s * 0.15})`, opacity: s }}>{fin}</div>
    </AbsoluteFill>
  );
};

const Progression = ({ couleur }) => {
  const f = useCurrentFrame(), { durationInFrames, width } = useVideoConfig();
  return <div style={{ position: 'absolute', left: 0, bottom: 0, height: Math.max(6, width * 0.008), width: `${(f / durationInFrames) * 100}%`, background: couleur }} />;
};

export const Montage = ({ video, segments, titre, sousTitre, fin, couleur, donneesCaptions }) => {
  const { fps } = useVideoConfig();
  const pages = donneesCaptions?.length ? createTikTokStyleCaptions({ captions: donneesCaptions, combineTokensWithinMilliseconds: 1200 }).pages : null;
  let t = Math.round(INTRO * fps);
  const plans = segments.map(([a, b], i) => {
    const d = Math.max(1, Math.round((b - a) * fps)), from = t; t += d;
    return (
      <Sequence key={i} from={from} durationInFrames={d}>
        <Plan video={video} debut={a} fin={b} zoom={i % 2 === 0} />
        {pages ? <SousTitres pages={pages} debut={a} couleur={couleur} /> : null}
      </Sequence>
    );
  });
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0d0c' }}>
      <Sequence durationInFrames={Math.round(INTRO * fps)}><Titre titre={titre} sousTitre={sousTitre} video={video} debut={segments[0][0]} couleur={couleur} /></Sequence>
      {plans}
      <Sequence from={t} durationInFrames={Math.round(FIN * fps)}><Fin fin={fin} couleur={couleur} /></Sequence>
      <Progression couleur={couleur} />
    </AbsoluteFill>
  );
};
