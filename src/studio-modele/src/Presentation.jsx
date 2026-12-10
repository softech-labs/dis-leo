import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from 'remotion';

export const DUREE_SCENE = 4.2;
const police = '"Inter", "Segoe UI", system-ui, sans-serif';

const Fond = ({ couleur }) => {
  const f = useCurrentFrame();
  const x = Math.sin(f / 90) * 6, y = Math.cos(f / 110) * 5;
  return <AbsoluteFill style={{ background: `radial-gradient(60% 50% at ${30 + x}% ${30 + y}%, ${couleur} 0%, transparent 60%), radial-gradient(50% 45% at ${72 - x}% ${70 - y}%, #3b6fa3 0%, transparent 60%), #0b0f0d` }} />;
};

const Scene = ({ s, une }) => {
  const f = useCurrentFrame(), { fps, width, durationInFrames } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 9, stiffness: 140 } });
  const sortie = interpolate(f, [durationInFrames - 8, durationInFrames], [1, 0], { extrapolateLeft: 'clamp' });
  const mots = s.titre.split(' ');
  return (
    <AbsoluteFill style={{ justifyContent: 'center', padding: width * 0.09, opacity: sortie, fontFamily: police, color: 'white' }}>
      <div style={{ fontSize: width * 0.11, transform: `scale(${0.4 + pop * 0.6}) rotate(${(1 - pop) * -12}deg)`, opacity: pop }}>{s.emoji}</div>
      <div style={{ fontSize: width * (une ? 0.1 : 0.085), fontWeight: 850, lineHeight: 1.03, letterSpacing: '-0.03em', margin: `${width * 0.03}px 0 ${width * 0.035}px` }}>
        {mots.map((m, i) => { const a = spring({ frame: f - 5 - i * 3, fps, config: { damping: 14 } }); return <span key={i} style={{ display: 'inline-block', marginRight: '.25em', opacity: a, transform: `translateY(${(1 - a) * 50}px)` }}>{m}</span>; })}
      </div>
      {s.points.map((p, i) => {
        const a = interpolate(f, [20 + i * 7, 32 + i * 7], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
        return <div key={i} style={{ display: 'flex', alignItems: 'center', gap: width * 0.025, fontSize: width * 0.043, fontWeight: une ? 500 : 600, color: une ? '#bfe3cc' : '#e9f3ec', marginBottom: width * 0.022, opacity: a, transform: `translateX(${(1 - a) * -40}px)` }}>
          {une ? null : <span style={{ width: width * 0.022, height: width * 0.022, borderRadius: '50%', background: '#5fae7e', boxShadow: '0 0 18px #5fae7e', flex: 'none' }} />}{p}
        </div>;
      })}
    </AbsoluteFill>
  );
};

export const Presentation = ({ titre, sousTitre, scenes, couleur = '#2f7d4f' }) => {
  const { fps, durationInFrames, width } = useVideoConfig(), f = useCurrentFrame();
  const d = Math.round(DUREE_SCENE * fps);
  const toutes = [{ emoji: '🦁', titre, points: sousTitre ? [sousTitre] : [], une: true }, ...scenes];
  return (
    <AbsoluteFill>
      <Fond couleur={couleur} />
      {toutes.map((s, i) => <Sequence key={i} from={i * d} durationInFrames={d}><Scene s={s} une={!!s.une} /></Sequence>)}
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: Math.max(6, width * 0.008), width: `${(f / durationInFrames) * 100}%`, background: '#5fae7e', boxShadow: '0 0 16px #5fae7e' }} />
    </AbsoluteFill>
  );
};
