import { Composition, staticFile } from 'remotion';
import { Montage, dureeTotale } from './Montage.jsx';
import { Presentation, DUREE_SCENE } from './Presentation.jsx';

// La durée et le format viennent de public/montage.json, préparé par Léo.
export const Racine = () => (
  <>
  <Composition
    id="Presentation"
    component={Presentation}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={300}
    defaultProps={{ titre: 'Présentation', sousTitre: '', scenes: [{ emoji: '✨', titre: 'Exemple', points: ['Un point'] }], largeur: 1080, hauteur: 1920 }}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round((props.scenes.length + 1) * DUREE_SCENE * 30), width: props.largeur || 1080, height: props.hauteur || 1920 })}
  />
  <Composition
    id="Montage"
    component={Montage}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={300}
    defaultProps={{ video: 'source.mp4', segments: [[0, 10]], titre: 'Mon montage', sousTitre: '', fin: 'Merci d’avoir regardé', couleur: '#2f7d4f', largeur: 1080, hauteur: 1920, captions: null }}
    calculateMetadata={async ({ props }) => {
      let captions = null;
      if (props.captions) { try { captions = await (await fetch(staticFile(props.captions))).json(); } catch { captions = null; } }
      return { durationInFrames: dureeTotale(props, 30), width: props.largeur, height: props.hauteur, props: { ...props, donneesCaptions: captions } };
    }}
  />
  </>
);
