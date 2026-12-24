// La neige vivante de l'accueil de Léo : elle tombe, s'entasse, se racle au curseur ; des bonshommes se forment et se cassent.
// Tout est dessiné sur ce PC avec WebGL 2, sans bibliothèque. Aucun appel réseau dans ce fichier.
//
// Le monde est en pixels : X vers la droite, Y vers le haut, Z vers toi. La caméra regarde un peu d'en haut :
//   écranY = -Y·COS + Z·SIN     (écranX = X)
// Un « tas » est une grille de hauteurs (le sol, ou le dessus d'une boîte de la page). Racler = creuser la grille.
const Neige = (() => {
  const TILT = 25 * Math.PI / 180, COS = Math.cos(TILT), SIN = Math.sin(TILT);
  const GRAVITE = 950, MAX_GRUMEAUX = 170, MAX_POUDRE = 260, MAX_BOULES = 8;
  const borne = (v, a, b) => v < a ? a : v > b ? b : v;
  const hasard = (a, b) => a + Math.random() * (b - a);
  const doux = t => { t = borne(t, 0, 1); return t * t * (3 - 2 * t); };

  // ---------- Les calculs (testés sans navigateur) ----------
  // Petit bruit lisse, pour des tas qui ne soient jamais plats.
  function bruit(x, y) {
    const g = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const i = Math.floor(x), j = Math.floor(y), u = doux(x - i), v = doux(y - j);
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  }

  class Tas {
    constructor({ x, large, profond, pas, rangs, max, pente = .9, sol = false }) {
      this.x = x; this.large = large; this.profond = profond; this.max = max; this.pente = pente; this.sol = sol;
      this.nx = Math.max(8, Math.round(large / pas) + 1); this.nz = rangs;
      this.dx = large / (this.nx - 1); this.dz = profond / (this.nz - 1);
      this.h = new Float32Array(this.nx * this.nz);
      this.cible = new Float32Array(this.nx * this.nz); // hauteur vers laquelle la neige qui tombe remplit
      this.change = true; this.agite = 0;
      for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
        const X = i * this.dx, Z = j * this.dz;
        this.cible[j * this.nx + i] = sol ? max * (.42 + .42 * bruit(X / 150 + 3, Z / 95) + .16 * bruit(X / 60, Z / 50 + 9) + .5 * Math.exp(-Z / 70) * bruit(X / 120, 2.5)) : max * (.55 + .35 * bruit(X / 58 + 5, 1) + .1 * bruit(X / 19, 4));
      }
    }
    remplir(part) { for (let k = 0; k < this.h.length; k++) this.h[k] = this.cible[k] * part; this.change = true; }
    hauteur(x, z) { // interpolée ; 0 en dehors
      const a = (x - this.x) / this.dx, b = z / this.dz;
      if (a < 0 || b < 0 || a > this.nx - 1 || b > this.nz - 1) return 0;
      const i = Math.min(a | 0, this.nx - 2), j = Math.min(b | 0, this.nz - 2), u = a - i, v = b - j, n = this.nx, h = this.h, k = j * n + i;
      return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v;
    }
    volume() { let s = 0; for (const v of this.h) s += v; return s * this.dx * this.dz; }
    // Applique f(poids 0..1, index) aux cases d'un disque.
    disque(x, z, r, f) {
      const i0 = Math.max(0, Math.ceil((x - r - this.x) / this.dx)), i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x) / this.dx));
      const j0 = Math.max(0, Math.ceil((z - r) / this.dz)), j1 = Math.min(this.nz - 1, Math.floor((z + r) / this.dz));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = this.x + i * this.dx - x, Z = j * this.dz - z, d = (X * X + Z * Z) / (r * r);
        if (d < 1) f(1 - d, j * this.nx + i);
      }
    }
    // Pose un volume de neige (px³) en cloche ; rien ne dépasse « trop » fois le maximum.
    poser(x, z, r, volume, trop = 1.7) {
      let total = 0; this.disque(x, z, r, w => { total += w * w; });
      if (!total || !(volume > 0)) return 0;
      const plafond = this.max * trop, k = volume / (total * this.dx * this.dz); let pose = 0;
      this.disque(x, z, r, (w, c) => { const av = this.h[c]; this.h[c] = Math.max(av, Math.min(plafond, av + w * w * k)); pose += this.h[c] - av; });
      this.change = true; this.agite = 40;
      return pose * this.dx * this.dz;
    }
    // Racle un disque. Rend le volume enlevé.
    racler(x, z, r, force = 1) {
      let v = 0;
      this.disque(x, z, r, (w, c) => { const garde = 1 - Math.min(1, w * 1.7) * force, av = this.h[c]; this.h[c] = av * garde; v += av - this.h[c]; });
      if (v > 0) { this.change = true; this.agite = 60; }
      return v * this.dx * this.dz;
    }
    // La neige trop raide s'éboule vers ses voisines. Le volume est conservé.
    ebouler() {
      if (this.agite <= 0) return; this.agite--;
      const { h, nx, nz } = this, mx = this.pente * this.dx, mz = this.pente * this.dz; let bouge = false;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (i < nx - 1) { const d = h[k] - h[k + 1], e = Math.abs(d) - mx; if (e > .02) { const t = Math.sign(d) * e * .25; h[k] -= t; h[k + 1] += t; bouge = true; } }
        if (j < nz - 1) { const d = h[k] - h[k + nx], e = Math.abs(d) - mz; if (e > .02) { const t = Math.sign(d) * e * .25; h[k] -= t; h[k + nx] += t; bouge = true; } }
      }
      if (bouge) this.change = true;
    }
    // La neige qui tombe rebouche doucement (duree = secondes pour refaire les deux tiers).
    recharger(dt, duree) {
      const t = 1 - Math.exp(-dt / duree); let b = false;
      for (let k = 0; k < this.h.length; k++) { const d = this.cible[k] - this.h[k]; if (d > .01) { this.h[k] += d * t; b = true; } }
      if (b) this.change = true;
    }
  }

  // De l'écran vers le sol : la case du sol visible sous le curseur (la plus proche de toi). null si le curseur est au-dessus.
  function versSol(sol, x, y) {
    if (!sol || x < sol.x || x > sol.x + sol.large) return null;
    for (let j = sol.nz - 1; j >= 0; j--) { const z = j * sol.dz; if (z < bord(sol, x)) return null; if (sol.y - sol.hauteur(x, z) * COS + z * SIN <= y) return z; }
    return null;
  }
  const bord = (sol, x) => sol.recul ? sol.recul[borne(Math.round((x - sol.x) / sol.dx), 0, sol.nx - 1)] : 0;

  // Les niveaux de dessin : on descend d'un cran si le PC peine, sans jamais remonter tout seul.
  const NIVEAUX = [{ dpr: 1.75, flocons: 1 }, { dpr: 1.25, flocons: .8 }, { dpr: 1, flocons: .6 }, { dpr: .7, flocons: .4 }];
  // cadence = durée d'une image quand c'est l'écran (ou l'économie d'énergie) qui va lentement, pas le PC.
  function prochainNiveau(niveau, ms, cadence = 0) { // ms = durée d'une image
    if (niveau >= NIVEAUX.length || ms < cadence * 1.25) return niveau;
    if (niveau === NIVEAUX.length - 1) return ms > 60 ? NIVEAUX.length : niveau; // dernier recours : décor immobile
    return ms > 60 ? NIVEAUX.length - 1 : ms > 24 ? niveau + 1 : niveau;
  }

  // ---------- Les nuanceurs (GLSL) ----------
  const COMMUN = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec2 uTaille;uniform float uTemps,uNuit,uVoile;uniform vec4 uBoules[${MAX_BOULES}];uniform vec4 uForme;uniform float uRayon;
const float CS=${COS.toFixed(6)},SN=${SIN.toFixed(6)};
vec4 projeter(vec3 p){float y=-p.y*CS+p.z*SN;return vec4(p.x/uTaille.x*2.-1.,1.-y/uTaille.y*2.,-(p.y*SN+p.z*CS)/4000.,1.);}
float hs(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float bosse(vec3 p){return vn(p*.055)*4.2+vn(p*.15)*1.5+vn(p*.47)*.34+vn(p*1.25)*.13;}
`;
  const LUMIERE = `
const vec3 L=normalize(vec3(-.62,.66,.42));
float boite(vec2 s){vec2 c=(uForme.xy+uForme.zw)*.5,d=abs(s-c)-(uForme.zw-uForme.xy)*.5+uRayon;return length(max(d,0.))+min(max(d.x,d.y),0.)-uRayon;}
// Ombres douces et contact des grosses boules, calculées exactement (pas de carte d'ombre à remplir).
vec2 ombres(vec3 P,vec3 N){float s=1.,a=1.;for(int i=0;i<${MAX_BOULES};i++){vec4 b=uBoules[i];if(b.w<1.)continue;vec3 o=b.xyz-P;float d=length(o);if(d<b.w*SOI)continue;
  float t=dot(o,L);if(t>0.){float e=length(o-L*t);s*=mix(1.,smoothstep(b.w*.62,b.w*1.22,e),.8*smoothstep(700.,60.,t));}
  a*=max(.2,1.-.75*max(0.,dot(N,o/d)*.75+.25)*(b.w*b.w)/(d*d));}return vec2(s,a);}
// La neige : lumière qui s'enroule, ciel bleuté dans les creux, grain, paillettes.
vec3 neige(vec3 P,vec3 Pl,vec3 N0,float ao){
 float e=.7,b=bosse(Pl);vec3 g=vec3(bosse(Pl+vec3(e,0,0))-b,bosse(Pl+vec3(0,e,0))-b,bosse(Pl+vec3(0,0,e))-b)/e;
 vec3 N=normalize(N0-g*.60);vec2 o=ombres(P,N0);
 float d=dot(N,L),w=max(0.,(d+.32)/1.32);w=w*w*.3+w*.7;
 float ciel=.5+.5*N.y;ao*=o.y;
 vec3 soleil=mix(vec3(.70,.675,.635),vec3(.50,.565,.615),uNuit),azur=mix(vec3(.42,.465,.53),vec3(.14,.185,.225),uNuit),rebond=mix(vec3(.17,.185,.21),vec3(.045,.062,.08),uNuit);
 vec3 c=soleil*w*o.x+azur*ciel*(.35+.65*ao)+rebond*ao;
 c+=mix(vec3(.035,.06,.095),vec3(.012,.03,.045),uNuit)*(1.-w)*(1.-ao*.5); // la lumière traverse un peu : creux bleus, jamais gris
 vec3 q=floor(Pl*.62);float h=hs(q+3.7);float k=step(.982,h)*pow(.5+.5*sin(uTemps*(1.1+h*1.7)+h*900.),6.);
 c+=k*o.x*w*mix(.55,.8,uNuit);
 c=mix(c,.74+.25*(1.-exp((.74-c)*5.6)),step(vec3(.74),c)); // les blancs ne brûlent pas
 return c*mix(vec3(.985,.995,1.),vec3(1.),uNuit);}
`;
  const VS_TAS = COMMUN + `
uniform sampler2D uH,uRecul;uniform ivec2 uN;uniform vec4 uT;uniform vec4 uB; // uT : x, y, largeur, profondeur ; uB : arrondi, débord, sol ?, plafond
out vec3 vP,vN;out float vH,vV,vC;
float H(ivec2 c){return texelFetch(uH,clamp(c,ivec2(0),uN-1),0).r;}
vec3 pt(ivec2 c){c=clamp(c,ivec2(0),uN-1);float h=H(c);vec2 t=vec2(c)/vec2(uN-1);float X=uT.x+t.x*uT.z;
 if(uB.z>.5){float Z=t.y*uT.w,v=Z-texelFetch(uRecul,ivec2(c.x,0),0).r;float r=clamp(v/90.,0.,1.);r=sqrt(1.-(1.-r)*(1.-r));return vec3(X,-uT.y/CS+h*r,Z);}
 float v=.5-.5*cos(3.14159265*t.y),de=min(t.x,1.-t.x)*uT.z,ex=1.-clamp(de/(6.+h),0.,1.);ex=sqrt(1.-ex*ex);
 float ev=pow(max(0.,1.-pow(abs(2.*v-1.),2.6)),.42),a=uB.x,dr=max(0.,a-de-a*.10);float chute=dr>0.?a-sqrt(max(0.,a*a-dr*dr)):0.;
 float lip=min(uB.y,h*.55)*(.35+1.1*vn(vec3(X/17.,1.5,2.5)))*smoothstep(.70,1.,v)*ex;
 return vec3(X,-(uT.y+chute)/CS+uT.w*SN/CS+h*ex*ev-lip,uT.w*v);}
void main(){ivec2 c=ivec2(gl_VertexID%uN.x,gl_VertexID/uN.x);vec3 p=pt(c);vP=p;
 vec3 a=pt(c+ivec2(1,0))-pt(c-ivec2(1,0)),b=pt(c+ivec2(0,1))-pt(c-ivec2(0,1));vN=normalize(cross(b,a)+vec3(0,1e-4,0));if(vN.y<0.&&uB.z>.5)vN=-vN;
 vH=H(c);vC=clamp(1.+(vH*4.-H(c+ivec2(2,0))-H(c-ivec2(2,0))-H(c+ivec2(0,2))-H(c-ivec2(0,2)))*.02,.45,1.08);
 vV=uB.z>.5?p.z-texelFetch(uRecul,ivec2(c.x,0),0).r:99.;gl_Position=projeter(p);}`;
  const FS_TAS = COMMUN + '#define SOI 0.\n' + LUMIERE + `
uniform vec4 uB;in vec3 vP,vN;in float vH,vV,vC;out vec4 sortie;
void main(){vec2 s=vec2(vP.x,-vP.y*CS+vP.z*SN);float a=1.;vec3 c;vec3 N=normalize(vN);
 if(uB.z>.5){float d=boite(s);if(d<0.||vV<0.)discard;a=smoothstep(0.,9.,vV);
  c=neige(vP,vP,N,vC);
  float g=vn(vP*vec3(.35,.35,.12))*.6+vn(vP*vec3(1.4,1.4,.4))*.4;vec3 herbe=mix(mix(vec3(.30,.42,.33),vec3(.52,.63,.55),g),mix(vec3(.05,.10,.08),vec3(.12,.19,.16),g),uNuit); // le sol gelé, sous la neige
  c=mix(herbe,c,smoothstep(.8,5.5,vH+g*2.));
  c*=1.-.30*exp(-max(0.,boite(s-vec2(0,7)))/11.);}
 else{N=normalize(N+vec3(0.,.30,.32));a=smoothstep(.35,2.2,vH);c=neige(vP,vP,N,min(1.,vC));c*=mix(1.,.86,smoothstep(0.,1.,-N.y));}
 a*=uVoile;sortie=vec4(c*a,a);}`;
  // Les boules de neige (grosses, grumeaux) : une sphère cabossée, dessinée en un seul lot.
  const VS_BOULE = COMMUN + `
layout(location=0) in vec3 aS;layout(location=1) in vec4 iP;layout(location=2) in vec4 iQ;layout(location=3) in vec2 iG;
out vec3 vP,vN,vL;out float vAo,vDevant;
vec3 tourne(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
float forme(vec3 d){return 1.+(vn(d*2.1+iG.x)-.5)*.16+(vn(d*5.3+iG.x*1.7)-.5)*.07;}
void main(){vec3 d=aS;float r=forme(d);vec3 t1=normalize(abs(d.y)<.9?cross(d,vec3(0,1,0)):vec3(1,0,0)),t2=cross(d,t1);float e=.12;
 vec3 d1=normalize(d+t1*e),d2=normalize(d+t2*e);vec3 n=normalize(cross(d1*forme(d1)-d*r,d2*forme(d2)-d*r));if(dot(n,d)<0.)n=-n;
 vL=d*r*iP.w+iG.x*31.;vN=tourne(iQ,n);vP=iP.xyz+tourne(iQ,d*r)*iP.w;vAo=mix(.55,1.,smoothstep(-1.05,.1,(vP.y-iP.y)/iP.w));vDevant=iG.y;gl_Position=projeter(vP);}`;
  const FS_BOULE = COMMUN + '#define SOI 1.08\n' + LUMIERE + `
in vec3 vP,vN,vL;in float vAo,vDevant;out vec4 sortie;
void main(){if(vDevant<.5&&boite(vec2(vP.x,-vP.y*CS+vP.z*SN))<0.)discard;sortie=vec4(neige(vP,vL,normalize(vN),vAo),1.)*uVoile;}`;
  // Les accessoires : charbon, carotte, branches, tuque et écharpe.
  const VS_OBJET = COMMUN + `
layout(location=0) in vec3 aS;layout(location=1) in vec3 aN;uniform mat4 uM;out vec3 vP,vN,vL;
void main(){vec4 p=uM*vec4(aS,1.);vP=p.xyz;vL=aS;vN=mat3(uM)*aN;gl_Position=projeter(vP);}`;
  const FS_OBJET = COMMUN + '#define SOI 1.12\n' + LUMIERE + `
uniform vec3 uC;uniform float uMat;in vec3 vP,vN,vL;out vec4 sortie;
void main(){if(boite(vec2(vP.x,-vP.y*CS+vP.z*SN))<0.)discard;vec3 N=normalize(vN),c=uC;float gl=0.;
 if(uMat>1.5){float a=atan(vL.z,vL.x)*15.,m=sin(a+sin(vL.y*34.)*.7);N=normalize(N+.22*m*normalize(vec3(-N.z,.01,N.x)));c*=.80+.24*m*m;if(uMat<2.5)c=mix(c,vec3(.93,.95,.93),smoothstep(.02,.0,abs(vL.y-.42)-.09));} // la laine
 else if(uMat>.5){c*=.72+.5*vn(vL*vec3(4.,9.,4.));} // écorce et carotte
 else gl=.5;
 vec2 o=ombres(vP,N);float w=max(0.,(dot(N,L)+.2)/1.2);
 vec3 j=vec3(.92,.88,.82)*w*o.x+vec3(.36,.41,.48)*(.5+.5*N.y)*o.y,n=vec3(.42,.50,.62)*w*o.x+vec3(.12,.17,.25)*(.5+.5*N.y)*o.y;
 vec3 H=normalize(L+vec3(0,SN,CS));c=c*mix(j,n,uNuit)+gl*pow(max(0.,dot(N,H)),30.)*o.x;sortie=vec4(c,1.)*uVoile;}`;
  // Flocons et poudre : des points. Les plus proches montrent leurs six branches.
  const VS_POINT = COMMUN + `
layout(location=0) in vec4 aP;layout(location=1) in vec3 aA;uniform float uDpr;out float vA,vG;out vec2 vR;
void main(){gl_Position=vec4(aP.x/uTaille.x*2.-1.,1.-aP.y/uTaille.y*2.,aP.z,1.);gl_PointSize=max(1.5,aP.w*uDpr);vA=aA.x;vR=vec2(cos(aA.y),sin(aA.y));vG=aA.z;}`;
  const FS_POINT = COMMUN + `
in float vA,vG;in vec2 vR;out vec4 sortie;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),a;
 if(vG>1.5){a=exp(-r*r*3.2)-.04;} // poudre
 else if(vG>.5){p=mat2(vR.x,vR.y,-vR.y,vR.x)*p;float k=abs(mod(atan(p.y,p.x)+.5236,1.0472)-.5236),x=r*cos(k),y=r*sin(k);
  a=smoothstep(.075,.02,y)*step(x,.92);a=max(a,smoothstep(.06,.015,abs(y-(x-.45)*.7))*step(.45,x)*step(x,.72));a=max(a,smoothstep(.055,.015,abs(y-(x-.2)*.75))*step(.2,x)*step(x,.42));a=max(a*.95,smoothstep(.95,.0,r)*.22);}
 else a=smoothstep(1.,.25,r);
 if(a<=.003)discard;a*=vA*uVoile;vec3 c=mix(mix(vec3(.50,.62,.74),vec3(1.),smoothstep(.95,.45,r)),vec3(.86,.91,1.),uNuit);if(vG>.5)c=mix(vec3(1.),vec3(.86,.91,1.),uNuit);sortie=vec4(c*a,a);}`;

  // ---------- Les formes ----------
  function sphere(a, b) {
    const s = [], f = []; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const t = j / b * Math.PI, p = i / a * 2 * Math.PI; s.push(Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)); }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = j * (a + 1) + i; f.push(k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1); }
    return { s, n: s, f };
  }
  function tour(profil, a, normales) { // une forme tournée autour de Y ; profil : [rayon, hauteur]
    const s = [], n = [], f = [], b = profil.length - 1;
    profil.forEach(([r, y], j) => { const p = profil[Math.max(0, j - 1)], q = profil[Math.min(b, j + 1)]; let nr = p[1] - q[1], ny = q[0] - p[0]; if (normales) [nr, ny] = normales(j); const l = Math.hypot(nr, ny) || 1;
      for (let i = 0; i <= a; i++) { const t = i / a * 2 * Math.PI; s.push(r * Math.cos(t), y, r * Math.sin(t)); n.push(nr / l * Math.cos(t), ny / l, nr / l * Math.sin(t)); } });
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = j * (a + 1) + i; f.push(k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1); }
    return { s, n, f };
  }
  const FORMES = {
    boule: () => sphere(14, 10),
    cone: () => tour([[0, 1], [.12, .96], [.34, .5], [.5, .06], [.42, 0], [0, 0]], 14),
    tige: () => tour([[.6, 1], [1, 0]], 7),
    anneau: () => tour(Array.from({ length: 13 }, (_, j) => { const t = j / 12 * 2 * Math.PI; return [1 + .26 * Math.cos(t), .30 * Math.sin(t)]; }), 30, j => [Math.cos(j / 12 * 2 * Math.PI), Math.sin(j / 12 * 2 * Math.PI)]),
    bonnet: () => tour([[0, 1.02], [.22, .99], [.5, .86], [.76, .62], [.95, .3], [1, 0]], 30),
    pan: () => tour([[.0, 1], [.5, .97], [.55, .5], [.62, .03], [0, 0]], 12),
  };

  // ---------- Petites matrices et rotations ----------
  const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qAxe = (x, y, z, t) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(t / 2) / l; return [x * s, y * s, z * s, Math.cos(t / 2)]; };
  const qVec = (q, v) => { const [x, y, z, w] = q, a = [y * v[2] - z * v[1] + w * v[0], z * v[0] - x * v[2] + w * v[1], x * v[1] - y * v[0] + w * v[2]]; return [v[0] + 2 * (y * a[2] - z * a[1]), v[1] + 2 * (z * a[0] - x * a[2]), v[2] + 2 * (x * a[1] - y * a[0])]; };
  function matrice(p, q, e) { const X = qVec(q, [e[0], 0, 0]), Y = qVec(q, [0, e[1], 0]), Z = qVec(q, [0, 0, e[2]]); return new Float32Array([...X, 0, ...Y, 0, ...Z, 0, ...p, 1]); }

  // ---------- L'état ----------
  let cv, gl, P = {}, forme = {}, lot, points, tex1 = null, grilles = new Map();
  let L = 0, H = 0, dpr = 1, niveau = 0, sol = null, rebords = [], textes = [], boites = [], forma = null, colonne = null;
  let reglage = { tombe: true, force: .7, vent: .2, nuit: false, reduit: false }, marche = false, raf = 0, avant = 0, temps = 0, voile = 0, nuit = 0, rafale = 0;
  let flocons = [], poudre = [], grumeaux = [], tombes = [], bonshommes = [], moyenne = 16, rythme = [], depuis = 0, cadence = 0, essai = null, dort = 0, reveil = 0, glisse = 25, surNiveau = null, fixeNiveau = false;
  const souris = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: 0, dedans: false };
  const mesures = { images: 0, js: 0, debut: 0 };

  function compiler(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('Neige : ' + gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const nom = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nom] = gl.getUniformLocation(p, nom); }
    return { p, u };
  }
  function tampon(cible, donnees, usage) { const b = gl.createBuffer(); gl.bindBuffer(cible, b); gl.bufferData(cible, donnees, usage || gl.STATIC_DRAW); return b; }
  function preparerGL() {
    P = { tas: compiler(VS_TAS, FS_TAS), boule: compiler(VS_BOULE, FS_BOULE), objet: compiler(VS_OBJET, FS_OBJET), point: compiler(VS_POINT, FS_POINT) };
    grilles = new Map(); forme = {}; tex1 = null;
    for (const [nom, f] of Object.entries(FORMES)) { const m = f(), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      tampon(gl.ARRAY_BUFFER, new Float32Array(m.s)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      tampon(gl.ARRAY_BUFFER, new Float32Array(m.n)); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      tampon(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.f)); forme[nom] = { vao, n: m.f.length }; }
    const lots = [[30, 20, 12], [12, 8, MAX_GRUMEAUX]]; // grosses boules, grumeaux
    lot = lots.map(([a, b, max]) => { const m = sphere(a, b), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      tampon(gl.ARRAY_BUFFER, new Float32Array(m.s)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); tampon(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.f));
      const d = new Float32Array(max * 10), t = tampon(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      [[1, 4, 0], [2, 4, 16], [3, 2, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(l, 1); });
      return { vao, n: m.f.length, d, t, max }; });
    { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const d = new Float32Array((520 + MAX_POUDRE) * 7), t = tampon(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); points = { vao, d, t }; }
    gl.bindVertexArray(null);
    for (const t of [sol, ...rebords]) if (t) { t.tex = null; t.change = true; if (t.sol) t.texRecul = null; }
  }
  function texture(w, h, d) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, d); return t; }
  function oublier(t) { if (!t || !gl) return; if (t.tex) gl.deleteTexture(t.tex); if (t.texRecul) gl.deleteTexture(t.texRecul); t.tex = t.texRecul = null; }
  function grille(nx, nz) { const cle = nx + 'x' + nz; let g = grilles.get(cle); if (g) return g;
    const f = new Uint32Array((nx - 1) * (nz - 1) * 6); let k = 0; for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; f[k++] = a; f[k++] = a + nx; f[k++] = a + 1; f[k++] = a + 1; f[k++] = a + nx; f[k++] = a + nx + 1; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = tampon(gl.ELEMENT_ARRAY_BUFFER, f); gl.bindVertexArray(null);
    if (grilles.size > 24) { for (const x of grilles.values()) { gl.deleteVertexArray(x.vao); gl.deleteBuffer(x.b); } grilles.clear(); }
    g = { vao, b, n: f.length }; grilles.set(cle, g); return g; }

  // ---------- La page : où sont les boîtes, les textes et la place libre ----------
  // plan = { largeur, hauteur, saisie:{x,y,l,h,r}, cartes:[…], textes:[…], colonne:{x,l,bas} } (pixels, dans le cadre du canvas)
  function placer(plan) {
    if (!(plan.largeur >= 50 && plan.hauteur >= 50)) return;
    const dejaL = L, dejaH = H; L = plan.largeur; H = plan.hauteur;
    if (L !== dejaL || H !== dejaH || !sol) {
      const bande = borne(H * .2, 96, 168), ancien = sol, meme = ancien && L === dejaL && Math.abs(bande - ancien.bande) < 30;
      if (!meme) { // la fenêtre a changé de largeur : le sol neuf garde les traces de l'ancien
        const profond = (bande + 34) / SIN; sol = new Tas({ x: -30, large: L + 60, profond, pas: 8, rangs: Math.round(profond / 8) + 1, max: 34, sol: true, pente: .5 });
        sol.bande = bande; sol.recul = new Float32Array(sol.nx); sol.but = new Float32Array(sol.nx); sol.reculChange = true; sol.remplir(.9);
        if (ancien) { for (let j = 0; j < sol.nz; j++) for (let i = 0; i < sol.nx; i++) { const x = sol.x + i * sol.dx, z = j * sol.dz; if (x <= ancien.x + ancien.large && z <= ancien.profond) sol.h[j * sol.nx + i] = ancien.hauteur(x, z); } oublier(ancien); }
        else reveil = temps + 2.2;
      }
      sol.y = H - sol.bande;
      if (ancien) { const d = (ancien === sol ? dejaH - H : dejaH - ancien.bande - sol.y) / COS; for (const b of bonshommes) { b.y = b.y.map(y => y + d); for (const q of b.parts) q.p[1] += d; } for (const o of [...tombes, ...grumeaux]) o.p[1] += d; }
      redimensionner();
    }
    // Un rebord par boîte. Une boîte qui n'a pas bougé garde sa neige.
    const veut = [plan.saisie && { ...plan.saisie, profond: 34, max: 19, pas: 5, rangs: 10, cle: 'saisie' }, ...(plan.cartes || []).map((c, i) => ({ ...c, profond: 13, max: 6.5, pas: 5, rangs: 8, cle: 'carte' + i }))].filter(b => b && b.l > 60);
    const suivants = veut.map(b => { const v = rebords.find(r => r.cle === b.cle && Math.abs(r.boite.l - b.l) < 1);
      if (v) { v.boite = b; v.x = b.x + b.r * .1; v.y = b.y + 2; return v; }
      const t = new Tas({ x: b.x + b.r * .1, large: b.l - b.r * .2, profond: b.profond, pas: b.pas, rangs: b.rangs, max: b.max, pente: 1.1 }); t.y = b.y + 2; t.boite = b; t.cle = b.cle; t.remplir(.35); return t; });
    rebords.filter(r => !suivants.includes(r)).forEach(oublier); rebords = suivants;
    boites = veut; textes = plan.textes || []; forma = plan.saisie || null; colonne = plan.colonne || null;
    // Le sol recule devant le texte de la colonne : jamais de neige sous une phrase.
    if (sol) for (let i = 0; i < sol.nx; i++) { const X = sol.x + i * sol.dx, c = colonne; let v = 0;
      if (c) { const dehors = Math.max(c.x - X, X - c.x - c.l, 0), k = 1 - doux((dehors - 4) / 70); v = Math.max(sol.profond * .15 * bruit(X / 190, 5.5), Math.max(0, (c.bas + 16 - sol.y) / SIN) * k); } sol.but[i] = Math.min(v, sol.profond); }
    placesLibres(); reveiller();
  }
  // Les bonshommes vivent dans les marges, à côté de la colonne de lecture.
  let places = [];
  function placesLibres() {
    places = []; if (!sol || !colonne) return;
    for (const [cote, a, b] of [[-1, 0, colonne.x], [1, colonne.x + colonne.l, L]]) { const marge = b - a; if (marge < 104) continue;
      const taille = borne(marge / 172, .6, 1.12) * borne(H / 760, .72, 1) * (cote < 0 ? 1 : .86);
      places.push({ cote, x: (a + b) / 2 + cote * 4, z: sol.profond * (cote < 0 ? .55 : .46), taille }); }
    bonshommes = bonshommes.filter(b => places.some(p => p.cote === b.cote)); // une marge disparue emporte son bonhomme
    for (const b of bonshommes) { const p = places.find(p => p.cote === b.cote); if (Math.abs(p.x - b.x) > 3) { const d = p.x - b.x; b.x = p.x; b.parts.forEach(q => q.p[0] += d); } }
  }
  function redimensionner() {
    if (!cv || !gl) return; const n = NIVEAUX[Math.min(niveau, NIVEAUX.length - 1)];
    dpr = Math.min(window.devicePixelRatio || 1, n.dpr); cv.width = Math.max(1, Math.round(L * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
  }

  // ---------- Les bonshommes ----------
  const R = [35, 26, 19], VERT = [.16, .46, .29], CHARBON = [.05, .055, .06], CAROTTE = [.86, .42, .13], BOIS = [.42, .31, .22], BLANC = [.93, .95, .93];
  function nouveauBonhomme(pl, fini = false) {
    const k = pl.taille, r = R.map(v => v * k), g = sol.y / COS; // hauteur du sol sans neige : Y = -g
    const base = -g + Math.max(8, sol.hauteur(pl.x, pl.z)) * .55;
    const y = [base + r[0] * .92, 0, 0]; y[1] = y[0] + r[0] * .74 + r[1] * .62; y[2] = y[1] + r[1] * .74 + r[2] * .66;
    const b = { cote: pl.cote, x: pl.x, z: pl.z, k, r, y, t: fini ? 99 : 0, graine: hasard(1, 90), penche: 0, vPenche: 0, touche: 0, parts: [], regard: -pl.cote * .32 };
    b.parts = r.map((rr, i) => ({ i, r: rr, plein: rr, p: [pl.x, y[i], pl.z], q: qAxe(hasard(-1, 1), 1, hasard(-1, 1), hasard(0, 6)), graine: hasard(1, 90), etat: fini ? 'pose' : 'attente' }));
    bonshommes.push(b); if (fini) sol.poser(pl.x, pl.z + 6, r[0] * 1.5, 14000 * k); return b;
  }
  const DUREE_BOULE = [3.1, 2.7, 2.4], DEPART = [0, 2.8, 5.2], FINI = 8.1;
  function animerBonhomme(b, dt) {
    b.t += dt;
    b.parts.forEach((q, i) => { if (q.etat === 'pose') return; const t = (b.t - DEPART[i]) / DUREE_BOULE[i]; if (t <= 0) return; q.etat = 'roule';
      // La boule arrive du bord en roulant : elle grossit et laisse sa trace. Les deux du haut sautent à leur place.
      const saut = i ? .74 : 1, u = Math.min(1, t / saut), e = 1 - (1 - u) * (1 - u), x0 = b.x + b.cote * (170 + i * 14) * b.k, z0 = b.z + (i ? 34 : -46) * b.k, zF = i ? b.z + b.r[0] * 1.25 : b.z, xF = i ? b.x + b.cote * b.r[0] * .5 : b.x;
      q.r = q.plein * (.26 + .74 * e); const X = x0 + (xF - x0) * e, Z = z0 + (zF - z0) * e + Math.sin(u * Math.PI) * 16 * b.k, g = -sol.y / COS;
      const dX = X - q.p[0], dZ = Z - q.p[2], d = q.lance ? Math.hypot(dX, dZ) : 0; q.lance = true;
      if (d > .01) q.q = qMul(qAxe(dZ, 0, -dX, d / q.r), q.q);
      if (u < 1) { const h = sol.hauteur(X, Z); q.p = [X, g + h * .55 + q.r * .94, Z]; if (d > .2 && u < .94) { sol.racler(X, Z, q.r * .62, .22); sol.agite = 20; } if (Math.random() < dt * 14) poudrer(X, q.p[1] - q.r * .7, Z, 1, 14); }
      else { const v = borne((t - saut) / (1 - saut), 0, 1), w = doux(v), bas = g + sol.hauteur(xF, zF) * .55 + q.r * .94; q.p = i ? [xF + (b.x - xF) * w, bas + (b.y[i] - bas) * w + Math.sin(v * Math.PI) * 30 * b.k, zF + (b.z - zF) * w] : [b.x, b.y[0], b.z]; }
      if (t >= 1) { q.etat = 'pose'; q.r = q.plein; q.p = [b.x, b.y[i], b.z]; if (i) { b.vPenche += b.cote * .5; poudrer(b.x, b.y[i] - q.r * .8, b.z + q.r * .5, 9, 40); } else sol.poser(b.x, b.z + 4, q.r * 1.5, 9000 * b.k); }
    });
    // Il se balance quand tu le frôles.
    if (reglage.reduit) b.penche = b.vPenche = 0;
    b.vPenche += (-b.penche * 60 - b.vPenche * 5) * dt; b.penche = borne(b.penche + b.vPenche * dt, -.22, .22);
  }
  const complet = b => b.parts.every(q => q.etat === 'pose');
  // Les accessoires d'un bonhomme : { forme, matrice, couleur, matiere, p, q, e }
  function accessoires(b) {
    if (!complet(b)) return []; const l = [], t = b.t - FINI, saute = d => { const v = borne((t - d) / .34, 0, 1); return v >= 1 ? 1 : v <= 0 ? 0 : 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2); };
    const tete = b.parts[2], corps = b.parts[1], ventre = b.parts[0], k = b.k, face = qAxe(0, 1, 0, b.regard);
    const sur = (part, az, el, r = 1) => { const v = qVec(face, [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]); return [part.p[0] + v[0] * part.r * r, part.p[1] + v[1] * part.r * r, part.p[2] + v[2] * part.r * r]; };
    const aj = (forme, p, q, e, couleur, matiere, d, groupe) => { const s = saute(d); if (s > 0) l.push({ forme, p, q, e: e.map(v => v * s), couleur, matiere, groupe }); };
    for (const s of [-1, 1]) aj('boule', sur(tete, s * .36, .17, .97), face, [2.7 * k, 3 * k, 2.2 * k], CHARBON, 0, .05 + .06 * s);
    for (let i = -2; i <= 2; i++) aj('boule', sur(tete, i * .19, -.42 + Math.abs(i) * .085, .985), face, [1.25 * k, 1.25 * k, 1 * k], CHARBON, 0, .3 + .04 * (i + 2));
    aj('cone', sur(tete, 0, -.06, .9), qMul(face, qAxe(1, 0, 0, Math.PI / 2 + .06)), [6.6 * k, 19 * k, 6.6 * k], CAROTTE, 1, .5);
    for (let i = 0; i < 3; i++) aj('boule', sur(i < 2 ? corps : ventre, 0, i < 2 ? .3 - i * .5 : .52, .985), face, [2.5 * k, 2.5 * k, 1.9 * k], CHARBON, 0, .55 + i * .07);
    for (const s of [-1, 1]) { const o = sur(corps, s * 1.45, .22, .86), q = qAxe(.12, 0, 1, -s * 1.08); aj('tige', o, q, [2.1 * k, 40 * k, 2.1 * k], BOIS, 1, .75, 'bras' + s);
      for (const [h, a, n] of [[.72, .62, 12], [.86, -.5, 10]]) { const c = qVec(q, [0, 40 * k * h, 0]); aj('tige', [o[0] + c[0], o[1] + c[1], o[2] + c[2]], qMul(q, qAxe(0, 0, 1, a)), [1.3 * k, n * k, 1.3 * k], BOIS, 1, .85, 'bras' + s); } }
    const cou = [corps.p[0], (corps.p[1] + corps.r * .74 + tete.p[1] - tete.r * .66) / 2, corps.p[2]];
    aj('anneau', cou, qMul(face, qAxe(1, 0, .3, .13)), [15.4 * k, 14 * k, 15.4 * k], VERT, 3, .95, 'écharpe');
    for (const [az, n, a] of [[.42, 27, .1], [.62, 21, .3]]) { const o = sur(corps, az, .72, 1.03), q = qMul(face, qMul(qAxe(0, 0, 1, a), qAxe(1, 0, 0, -.42))), c = qVec(q, [0, -n * k, 0]); aj('pan', [o[0] + c[0], o[1] + c[1], o[2] + c[2]], q, [8 * k, n * k, 4.4 * k], VERT, 3, 1, 'écharpe'); }
    const chute = Math.max(0, 1 - Math.max(0, t - 1.1) / .3) * 60 * k; // la tuque tombe sur sa tête
    if (t > 1.1) { const q = qMul(face, qMul(qAxe(1, 0, 0, -.30), qAxe(0, 0, 1, -.12 * b.cote))), o = sur(tete, Math.PI, 1.25, .50), H3 = v => { const c = qVec(q, [0, v, 0]); return [o[0] + c[0], o[1] + c[1] + chute, o[2] + c[2]]; };
      l.push({ forme: 'bonnet', p: H3(tete.r * .12), q, e: [tete.r * .93, tete.r * 1.12, tete.r * .93], couleur: VERT, matiere: 2, groupe: 'tuque' }, { forme: 'anneau', p: H3(tete.r * .15), q, e: [tete.r * .84, tete.r * .82, tete.r * .84], couleur: BLANC, matiere: 3, groupe: 'tuque' }, { forme: 'boule', p: H3(tete.r * 1.34), q, e: [6.2 * k, 6.2 * k, 6.2 * k], couleur: BLANC, matiere: 3, groupe: 'tuque' }); }
    if (b.penche) { const c = Math.cos(b.penche), s = Math.sin(b.penche), y0 = b.y[0] - b.r[0], q = qAxe(0, 0, 1, b.penche); for (const o of l) { const X = o.p[0] - b.x, Y = o.p[1] - y0; o.p = [b.x + X * c - Y * s, y0 + X * s + Y * c, o.p[2]]; o.q = qMul(q, o.q); } }
    return l;
  }
  function placePart(b, q) { if (!b.penche) return q.p; const c = Math.cos(b.penche), s = Math.sin(b.penche), y0 = b.y[0] - b.r[0], X = q.p[0] - b.x, Y = q.p[1] - y0; return [b.x + X * c - Y * s, y0 + X * s + Y * c, q.p[2]]; }

  // Une boule éclate : des grumeaux, de la poudre, et tout retombe sur le sol.
  function eclater(p, r, vx, vy) {
    const n = Math.round(9 + r * .55);
    for (let i = 0; i < n; i++) { const a = hasard(0, 6.28), u = hasard(-1, 1), s = Math.sqrt(1 - u * u), d = r * Math.cbrt(Math.random()) * .8, v = [Math.cos(a) * s, u, Math.sin(a) * s];
      grumeau(p[0] + v[0] * d, p[1] + v[1] * d, p[2] + v[2] * d, vx * hasard(.15, .6) + v[0] * hasard(30, 150), vy * hasard(.1, .4) + v[1] * 90 + hasard(20, 170), v[2] * hasard(30, 130), r * (Math.random() < .25 ? hasard(.24, .38) : hasard(.08, .2)), 0); }
    poudrer(p[0], p[1], p[2], 26, r * 3.2, vx * .22, vy * .12);
  }
  function casser(b, quelle, vx, vy) {
    if (reglage.reduit) { bonshommes = bonshommes.filter(x => x !== b); reveil = temps + 14; return; } // mouvement réduit : il disparaît d'un coup
    const objets = accessoires(b); let choc = quelle.i;
    for (const q of b.parts) { if (q.etat === 'attente') continue; const p = placePart(b, q);
      if (q.i === choc) eclater(p, q.r, vx, vy);
      else if (q.i > choc || q.etat !== 'pose') tombes.push({ boule: true, p: [...p], v: [vx * .22 + hasard(-30, 30), hasard(10, 60), hasard(-20, 50)], q: q.q, w: [hasard(-3, 3), 0, hasard(-3, 3)], r: q.r, graine: q.graine, vie: 12 });
      else tombes.push({ boule: true, reste: true, p: [...p], v: [0, 0, 0], q: q.q, w: [0, 0, 0], r: q.r, graine: q.graine, vie: 30, b: 0 }); }
    const chefs = {}; // la tuque, l'écharpe et chaque bras tombent d'un seul morceau
    for (const o of objets) { const chef = o.groupe && chefs[o.groupe]; if (chef) { chef.avec.push({ ...o, ecart: o.p.map((v, i) => v - chef.p[i]), q0: o.q }); continue; }
      const grand = o.forme !== 'boule'; tombes.push({ ...o, p: [...o.p], v: [vx * hasard(.1, .34) + hasard(-50, 50), hasard(60, 210), hasard(-20, 90)], w: [hasard(-6, 6), hasard(-3, 3), hasard(-6, 6)], r: grand ? 4 * b.k : 2, vie: hasard(9, 13), depart: [-o.q[0], -o.q[1], -o.q[2], o.q[3]], avec: [] }); if (o.groupe) chefs[o.groupe] = tombes[tombes.length - 1]; }
    bonshommes = bonshommes.filter(x => x !== b); reveil = Math.max(reveil, temps + hasard(14, 20));
  }
  function grumeau(x, y, z, vx, vy, vz, r, devant) { if (fige()) return; if (grumeaux.length >= MAX_GRUMEAUX) grumeaux.shift(); grumeaux.push({ p: [x, y, z], v: [vx, vy, vz], r: Math.max(1.1, r), q: qAxe(hasard(-1, 1), hasard(-1, 1), 1, hasard(0, 6)), w: [hasard(-1, 1), hasard(-1, 1), hasard(-1, 1)], tourne: hasard(1, 9), graine: hasard(1, 90), devant, vie: 5 }); }
  function poudrer(x, y, z, n, etendue, vx = 0, vy = 0) { if (fige()) return; const sx = x, sy = -y * COS + z * SIN; for (let i = 0; i < n; i++) { if (poudre.length >= MAX_POUDRE) poudre.shift(); const a = hasard(0, 6.28), d = Math.random() * etendue * .4; poudre.push({ x: sx + Math.cos(a) * d, y: sy + Math.sin(a) * d * .7, vx: vx + Math.cos(a) * etendue * hasard(.1, .7), vy: -vy + Math.sin(a) * etendue * .5 - 16, t: hasard(4, 15), vie: 1, duree: hasard(.6, 1.7), z: -(y * SIN + z * COS + 30) / 4000 }); } }

  // ---------- Le curseur ----------
  function curseur(x, y, quand) {
    const dt = borne((quand - souris.t) / 1000, .004, .1), neuf = !souris.dedans || quand - souris.t > 250;
    const x0 = neuf ? x : souris.x, y0 = neuf ? y : souris.y; souris.vx = neuf ? 0 : (x - x0) / dt; souris.vy = neuf ? 0 : (y - y0) / dt;
    const v = Math.hypot(souris.vx, souris.vy); if (v > 2600) { souris.vx *= 2600 / v; souris.vy *= 2600 / v; }
    souris.x = x; souris.y = y; souris.t = quand; souris.dedans = true;
    const n = Math.min(24, Math.ceil(Math.hypot(x - x0, y - y0) / 9)); if (!n) return;
    for (let i = 1; i <= n; i++) toucher(x0 + (x - x0) * i / n, y0 + (y - y0) * i / n);
    reveiller();
  }
  function toucher(x, y) {
    const v = Math.hypot(souris.vx, souris.vy), sens = Math.sign(souris.vx) || 1; let rebord = false;
    for (const t of rebords) { if (x < t.x - 6 || x > t.x + t.large + 6) continue; const h = t.hauteur(borne(x, t.x, t.x + t.large), t.profond * .5); if (h < .4 || y > t.y + 9 || y < t.y - t.profond * SIN - h * COS - 9) continue;
      const gros = t.cle === 'saisie' ? 1 : .55, r = 17 * (.6 + gros * .4); const vol = racleLarge(t, x, r); rebord = true; if (vol <= 1) continue;
      const devant = x + sens * (r + 7); if (v > 40 && devant > t.x && devant < t.x + t.large) t.poser(devant, t.profond * .5, r * .9, vol * .5);
      const k = Math.min(5, vol / 420 * (v > 40 ? 1 : .4)); for (let i = 0; i < k; i++) if (Math.random() < k - i) grumeau(x + hasard(-8, 8), -(t.y - h * .5) / COS + t.profond * SIN / COS, t.profond + 2, souris.vx * hasard(.1, .32) + hasard(-20, 20), hasard(20, 130), hasard(30, 110), hasard(1.3, 4.6) * gros, 1);
      if (Math.random() < .5) poudrer(x, -(t.y - h * .6) / COS + t.profond * SIN / COS, t.profond, 2, 22, souris.vx * .12, 0);
    }
    if (rebord || boites.some(b => x > b.x && x < b.x + b.l && y > b.y && y < b.y + b.h)) return; // au-dessus d'une boîte, tu utilises la page, pas la pelle
    for (const b of [...bonshommes]) for (const q of b.parts) { if (q.etat === 'attente') continue; const p = placePart(b, q), sy = -p[1] * COS + p[2] * SIN, d = Math.hypot(x - p[0], y - sy); if (d > q.r * 1.02) continue;
      if (v > 230) { casser(b, q, souris.vx, -souris.vy); return; } b.vPenche += borne(-souris.vx * .0035, -.25, .25); }
    for (const o of [...tombes]) if (o.boule && Math.hypot(x - o.p[0], y - (-o.p[1] * COS + o.p[2] * SIN)) < o.r && v > 160) { eclater(o.p, o.r, souris.vx, -souris.vy); tombes = tombes.filter(k => k !== o); }
    const z = versSol(sol, x, y); if (z === null || v < 6) return;
    const r = 25, vol = sol.racler(x, z, r, borne(.3 + v / 900, .3, .85)); if (vol < 60) return;
    const dz = souris.vy / SIN * .5, l = Math.hypot(souris.vx, dz) || 1, ux = souris.vx / l, uz = dz / l; // la neige part devant et sur les côtés
    sol.poser(x + ux * (r + 9), z + uz * (r + 9), 17, vol * .5); for (const s of [-1, 1]) sol.poser(x - uz * s * (r + 3), z + ux * s * (r + 3), 14, vol * .21);
    if (v > 130) { const k = Math.min(3, vol / 9000 * v / 500 + .25); for (let i = 0; i < k; i++) if (Math.random() < k - i) grumeau(x + ux * r + hasard(-9, 9), -sol.y / COS + 22, z + uz * r, ux * v * hasard(.12, .36) + hasard(-30, 30), hasard(60, 210), uz * v * .1 + hasard(-20, 40), hasard(1.5, 5), 0); if (Math.random() < .35) poudrer(x + ux * r, -sol.y / COS + 26, z + uz * r, 2, 26, souris.vx * .16, 0); }
  }
  // Sur un rebord étroit, on racle toute la profondeur d'un coup.
  function racleLarge(t, x, r) { let v = 0; for (let i = Math.max(0, Math.ceil((x - r - t.x) / t.dx)); i <= Math.min(t.nx - 1, Math.floor((x + r - t.x) / t.dx)); i++) { const d = (t.x + i * t.dx - x) / r, f = 1 - Math.min(1, (1 - d * d) * 1.5) * .8; for (let j = 0; j < t.nz; j++) { const k = j * t.nx + i; v += t.h[k] * (1 - f); t.h[k] *= f; } } if (v > 0) { t.change = true; t.agite = 40; } return v * t.dx * t.dz; }

  // ---------- Le temps qui passe ----------
  function nouveauFlocon(f, partout) { const p = Math.random(); f.proche = p > .93 ? 2 : p > .45 ? 1 : 0; const c = f.proche; f.t = c === 2 ? hasard(11, 20) : c ? hasard(4, 8) : hasard(2.2, 4); f.g = c === 2 || (c && f.t > 7) ? 1 : 0;
    f.x = hasard(-60, L + 60); f.y = partout ? hasard(-20, H) : hasard(-60, -12); f.vy = (c === 2 ? hasard(78, 112) : c ? hasard(46, 74) : hasard(24, 40)); f.ph = hasard(0, 6.28); f.am = hasard(8, 26) * (c + 1) * .5; f.a = c === 2 ? hasard(.5, .75) : c ? hasard(.75, 1) : hasard(.45, .75); f.rot = hasard(0, 6.28); f.vr = hasard(-.8, .8); f.px = 0; f.pose = c === 1 || Math.random() < .3; f.z = Math.random(); return f; }
  function avancer(dt) {
    temps += dt; nuit += ((reglage.nuit ? 1 : 0) - nuit) * Math.min(1, dt * 3); voile = Math.min(1, voile + dt * 1.6);
    rafale = reglage.vent * (26 + 34 * bruit(temps * .22, 1.3) + 46 * Math.max(0, bruit(temps * .09, 7) - .6) * 2.5) * (bruit(temps * .03, 3) > .35 ? 1 : -.6);
    const n = !reglage.tombe || fige() ? 0 : Math.round(borne(L * H / 2900, 80, 460) * borne(reglage.force, .25, 1.2) * NIVEAUX[niveau].flocons);
    while (flocons.length < n) flocons.push(nouveauFlocon({}, temps < .2)); // au début le ciel est déjà plein
    const sorties = [];
    for (const f of flocons) { f.px *= 1 - Math.min(1, dt * 2.2); // le curseur fait un petit vent
      const dx = f.x - souris.x, dy = f.y - souris.y, d2 = dx * dx + dy * dy; if (d2 < 8100 && temps - souris.vif < .2) { const k = (1 - d2 / 8100) * dt * 5; f.px += souris.vx * k * .35; f.y += souris.vy * k * .01; }
      f.x += (rafale * (.5 + f.proche * .35) + Math.cos(temps * 1.3 + f.ph) * f.am + borne(f.px, -260, 260)) * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.x < -70) f.x += L + 130; else if (f.x > L + 70) f.x -= L + 130;
      let fin = f.y > H + 20;
      if (f.pose && !fin) { for (const t of rebords) if (f.x > t.x + 3 && f.x < t.x + t.large - 3) { const s = t.y - t.profond * SIN * (1 - f.z) - t.hauteur(f.x, t.profond * f.z) * COS * .9; if (f.y >= s && f.y - f.vy * dt < s + 1) { t.poser(f.x, t.profond * .5, 24, f.t * f.t * (t.cle === 'saisie' ? 5 : 1.6), 1.12); fin = true; break; } }
        if (!fin && sol && f.y > sol.y - 40) { const z = f.z * sol.profond; if (z > bord(sol, f.x) + 8 && f.y >= sol.y - sol.hauteur(f.x, z) * COS + z * SIN) { sol.poser(f.x, z, 26, f.t * f.t * 9, 1.15); fin = true; } } }
      if (fin) sorties.push(f); }
    for (const f of sorties) if (flocons.length > n) flocons.splice(flocons.indexOf(f), 1); else nouveauFlocon(f, false);
    if (reglage.tombe && !fige()) { for (const t of rebords) t.recharger(dt, 46 / borne(reglage.force, .3, 1.2)); sol && sol.recharger(dt, 60 / borne(reglage.force, .3, 1.2)); }
    if (sol) { let b = false; for (let i = 0; i < sol.nx; i++) { const d = sol.but[i] - sol.recul[i]; if (Math.abs(d) > .3) { sol.recul[i] += d * (reglage.reduit ? 1 : Math.min(1, dt * 5)); b = true; } } if (b) sol.reculChange = true; }
    for (const t of [sol, ...rebords]) if (t) do t.ebouler(); while (reglage.reduit && t.agite > 0);
    // De temps en temps, un paquet trop lourd glisse tout seul de la barre.
    glisse -= dt; const barre = rebords.find(t => t.cle === 'saisie');
    if (glisse < 0 && reglage.tombe && !fige()) { glisse = hasard(22, 45); if (barre && barre.hauteur(barre.x + barre.large / 2, barre.profond / 2) > 9) { const x = barre.x + hasard(.1, .9) * barre.large, vol = racleLarge(barre, x, hasard(20, 34)); for (let i = 0; i < Math.min(9, vol / 500); i++) grumeau(x + hasard(-22, 22), -(barre.y - 7) / COS + barre.profond * SIN / COS, barre.profond + 3, hasard(-14, 14), hasard(0, 30), hasard(20, 60), hasard(1.6, 5), 1); poudrer(x, -(barre.y - 5) / COS + barre.profond * SIN / COS, barre.profond, 8, 30); } }
    // Les bonshommes se forment, l'un après l'autre, là où la place est libre.
    if (fige()) { flocons = []; for (const p of places) if (!bonshommes.some(b => b.cote === p.cote) && !tombes.some(o => Math.abs(o.p[0] - p.x) < 120) && temps > reveil - 2.2) nouveauBonhomme(p, true); }
    else if (temps > reveil && !bonshommes.some(b => !complet(b))) { const p = places.find(p => !bonshommes.some(b => b.cote === p.cote) && !tombes.some(o => Math.abs(o.p[0] - p.x) < 120)); if (p) { nouveauBonhomme(p); reveil = temps + 13; } }
    for (const b of bonshommes) animerBonhomme(b, dt);
    chutes(dt);
    for (const p of poudre) { p.vie -= dt / p.duree; p.vx *= 1 - dt * 2; p.vy = p.vy * (1 - dt * 2) + 30 * dt; p.x += (p.vx + rafale * .4) * dt; p.y += p.vy * dt; } poudre = poudre.filter(p => p.vie > 0);
  }
  function chutes(dt) {
    const g0 = sol ? -sol.y / COS : -1e4, garde = [];
    for (const m of grumeaux) { m.vie -= dt; m.v[1] -= GRAVITE * dt; for (let i = 0; i < 3; i++) m.p[i] += m.v[i] * dt; m.q = qMul(qAxe(...m.w, m.tourne * dt), m.q);
      const sy = -m.p[1] * COS + m.p[2] * SIN; if (m.devant && forma && sy > forma.y + 8) m.r *= 1 - dt * 9; // tombé devant la barre, il fond : ta phrase reste lisible
      if (m.vie <= 0 || m.r < .7 || sy > H + 40 || m.p[0] < -60 || m.p[0] > L + 60 || !sol) continue;
      const z = borne(m.p[2], 0, sol.profond), h = sol.hauteur(m.p[0], z); if (!m.devant && m.v[1] < 0 && z >= bord(sol, m.p[0]) && m.p[1] - m.r * .4 < g0 + h) { sol.poser(m.p[0], z, Math.max(12, m.r * 2.1), 4.19 * m.r ** 3 * .8 + 40); if (m.r > 5) poudrer(m.p[0], g0 + h + 3, z, 2, 18); continue; }
      garde.push(m); }
    grumeaux = garde;
    const reste = [];
    for (const o of tombes) { o.vie -= dt; if (o.vie <= 0) { if (o.boule) eclater(o.p, o.r * .8, 0, 0); continue; }
      const h = sol ? sol.hauteur(o.p[0], borne(o.p[2], 0, sol.profond)) : 0, bas = g0 + h * .6 + o.r * (o.boule ? .92 : 1); if (o.repos) { reste.push(o); continue; }
      o.v[1] -= GRAVITE * dt; for (let i = 0; i < 3; i++) o.p[i] += o.v[i] * dt; o.p[2] = Math.min(o.p[2], sol ? sol.profond * .92 : 1e4);
      const w = Math.hypot(...o.w); if (w > .01) o.q = qMul(qAxe(...o.w, w * dt), o.q);
      if (o.p[1] <= bas && o.v[1] <= 0) { if (o.boule && !o.reste && o.v[1] < -170) { eclater([o.p[0], bas, o.p[2]], o.r, o.v[0], 60); continue; }
        o.p[1] = bas; if (o.v[1] < -90 && !o.boule) { o.v[1] *= -.24; o.v[0] *= .5; o.v[2] *= .5; o.w = o.w.map(x => x * .5); } else { o.v = [0, 0, 0]; o.w = [0, 0, 0]; o.repos = true; } }
      reste.push(o); }
    tombes = reste;
  }

  // ---------- Le dessin ----------
  function commun(pr, nb) { gl.useProgram(pr.p); const u = pr.u; gl.uniform2f(u.uTaille, L, H); gl.uniform1f(u.uTemps, temps); gl.uniform1f(u.uNuit, nuit); gl.uniform1f(u.uVoile, voile); if (u.uBoules) gl.uniform4fv(u.uBoules, nb);
    if (u.uForme) { const f = forma; f ? gl.uniform4f(u.uForme, f.x, f.y, f.x + f.l, f.y + f.h) : gl.uniform4f(u.uForme, -999, -999, -990, -990); gl.uniform1f(u.uRayon, f ? f.r : 0); } return u; }
  function dessinerTas(t, u) {
    gl.activeTexture(gl.TEXTURE0); if (!t.tex) { t.tex = texture(t.nx, t.nz, t.h); t.change = false; } else { gl.bindTexture(gl.TEXTURE_2D, t.tex); if (t.change) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.nx, t.nz, gl.RED, gl.FLOAT, t.h); t.change = false; } }
    gl.activeTexture(gl.TEXTURE1); if (t.sol) { if (!t.texRecul) t.texRecul = texture(t.nx, 1, t.recul); else { gl.bindTexture(gl.TEXTURE_2D, t.texRecul); if (t.reculChange) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.nx, 1, gl.RED, gl.FLOAT, t.recul); t.reculChange = false; } } } else { tex1 ??= texture(1, 1, new Float32Array(1)); gl.bindTexture(gl.TEXTURE_2D, tex1); }
    gl.uniform2i(u.uN, t.nx, t.nz); gl.uniform4f(u.uT, t.x, t.y, t.large, t.profond); gl.uniform4f(u.uB, t.sol ? 0 : t.boite.r, t.cle === 'saisie' ? 8 : 3, t.sol ? 1 : 0, t.max);
    const g = grille(t.nx, t.nz); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
  }
  function dessiner() {
    if (!gl || gl.isContextLost()) return;
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const grosses = [], objets = []; for (const b of bonshommes) { for (const q of b.parts) if (q.etat !== 'attente') grosses.push({ p: placePart(b, q), r: q.r, q: q.q, graine: q.graine }); objets.push(...accessoires(b)); }
    for (const o of tombes) { if (o.boule) { grosses.push(o); continue; } const k = Math.min(1, o.vie / 1.2), d = qMul(o.q, o.depart); objets.push({ ...o, e: o.e.map(v => v * k) }); // à la fin, l'objet rapetisse et disparaît
      for (const a of o.avec) { const v = qVec(d, a.ecart); objets.push({ ...a, p: [o.p[0] + v[0] * k, o.p[1] + v[1] * k, o.p[2] + v[2] * k], q: qMul(d, a.q0), e: a.e.map(x => x * k) }); } }
    const nb = new Float32Array(MAX_BOULES * 4); grosses.slice(0, MAX_BOULES).forEach((b, i) => nb.set([...b.p, b.r], i * 4));
    let u = commun(P.tas, nb); gl.uniform1i(u.uH, 0); gl.uniform1i(u.uRecul, 1); if (sol) dessinerTas(sol, u);
    u = commun(P.boule, nb);
    [grosses, grumeaux].forEach((liste, k) => { const l = lot[k], n = Math.min(liste.length, l.max); if (!n) return; for (let i = 0; i < n; i++) { const o = liste[i]; l.d.set([o.p[0], o.p[1], o.p[2], o.r, ...o.q, o.graine, o.devant ? 1 : 0], i * 10); } gl.bindVertexArray(l.vao); gl.bindBuffer(gl.ARRAY_BUFFER, l.t); gl.bufferSubData(gl.ARRAY_BUFFER, 0, l.d, 0, n * 10); gl.drawElementsInstanced(gl.TRIANGLES, l.n, gl.UNSIGNED_SHORT, 0, n); });
    if (objets.length) { u = commun(P.objet, nb); for (const o of objets) { gl.uniformMatrix4fv(u.uM, false, matrice(o.p, o.q, o.e)); gl.uniform3fv(u.uC, o.couleur); gl.uniform1f(u.uMat, o.matiere); const f = forme[o.forme]; gl.bindVertexArray(f.vao); gl.drawElements(gl.TRIANGLES, f.n, gl.UNSIGNED_SHORT, 0); } }
    gl.clear(gl.DEPTH_BUFFER_BIT); u = commun(P.tas, nb); for (const t of rebords) dessinerTas(t, u); // la neige posée sur les boîtes, devant le décor
    u = commun(P.point, nb); gl.uniform1f(u.uDpr, dpr); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); const d = points.d; let n = 0;
    for (const f of flocons) { if (n >= 520) break; let a = f.a; if (boites.some(b => f.x > b.x && f.x < b.x + b.l && f.y > b.y && f.y < b.y + b.h)) continue; // derrière les boîtes
      if (textes.some(b => f.x > b.x - 6 && f.x < b.x + b.l + 6 && f.y > b.y - 4 && f.y < b.y + b.h + 4)) a *= .22; // presque invisible devant une phrase
      d.set([f.x, f.y, 0, f.t * (f.g ? 1.5 : 1), a, f.rot, f.g], n++ * 7); }
    for (const p of poudre) d.set([p.x, p.y, 0, p.t * (2.4 - p.vie), p.vie * .55, 0, 2], n++ * 7);
    if (n) { gl.bindVertexArray(points.vao); gl.bindBuffer(gl.ARRAY_BUFFER, points.t); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 7); gl.drawArrays(gl.POINTS, 0, n); }
    gl.bindVertexArray(null);
  }

  // ---------- La boucle : elle s'arrête dès que plus rien ne bouge ----------
  const fige = () => reglage.reduit || niveau >= NIVEAUX.length; // décor posé, sans animation
  const animee = () => (reglage.tombe && !fige()) || voile < 1 || Math.abs(nuit - (reglage.nuit ? 1 : 0)) > .01 || poudre.length || grumeaux.length || flocons.length || tombes.some(o => !o.repos || o.vie < 1.3) || [sol, ...rebords].some(t => t && (t.agite > 0 || t.change || t.reculChange)) || bonshommes.some(b => b.t < FINI + 2 || Math.abs(b.penche) + Math.abs(b.vPenche) > .002);
  function boucle(t) {
    raf = 0; if (!marche || document.hidden) return;
    if (avant && t - avant < 11) { raf = requestAnimationFrame(boucle); return; } // jamais plus de 90 images par seconde
    const ecart = avant ? t - avant : 16, dt = borne(ecart / 1000, .001, .05); avant = t; const j0 = performance.now();
    if (reglage.reduit) { voile = 1; nuit = reglage.nuit ? 1 : 0; }
    avancer(dt); dessiner(); mesures.images++; mesures.js += performance.now() - j0;
    if (rythme.length < 240) rythme.push(ecart); // toutes les 1,5 s, on regarde l'image du milieu : un à-coup isolé ne compte pas
    if (t - depuis > 1500 && rythme.length > 3) { moyenne = rythme.sort((a, b) => a - b)[rythme.length >> 1]; rythme = []; depuis = t; 
      let n = niveau;
      if (!fixeNiveau) {
        if (essai && moyenne > essai.ms * .85 && moyenne < 45) { cadence = moyenne; n = essai.niveau; essai = null; } // alléger n'a rien changé : c'est la cadence de l'écran, on remonte
        else { n = prochainNiveau(niveau, moyenne, cadence); essai = n !== niveau ? { ms: moyenne, niveau } : null; }
      }
      if (n !== niveau) { niveau = n; redimensionner(); dessiner(); surNiveau?.(niveau); }
    }
    if (animee()) raf = requestAnimationFrame(boucle);
    else { // on dort jusqu'au prochain événement : un débris qui s'efface, un bonhomme à refaire
      avant = 0; dort = performance.now(); clearTimeout(boucle.tard); const attentes = tombes.map(o => o.vie - 1.2); if (places.length > bonshommes.length) attentes.push(reveil - temps);
      if (attentes.length) boucle.tard = setTimeout(reveiller, Math.max(50, Math.min(...attentes) * 1000));
    }
  }
  // Le temps dormi compte (les débris finissent par disparaître), mais une seule fois.
  function rattraper() { if (!dort) return; const d = Math.max(0, (performance.now() - dort) / 1000); dort = 0; temps += d; for (const o of tombes) o.vie -= d; }
  function reveiller() { clearTimeout(boucle.tard); if (marche && !raf && !document.hidden && gl && !gl.isContextLost()) { rattraper(); avant = 0; rythme = []; depuis = performance.now(); raf = requestAnimationFrame(boucle); } }

  // ---------- Ce que la page utilise ----------
  // Rend false si ce navigateur ne sait pas dessiner en WebGL 2.
  function demarrer(canvas, options = {}) {
    if (options.surNiveau) surNiveau = options.surNiveau;
    if (!gl) { cv = canvas; try { gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' }); if (!gl) return false; preparerGL(); } catch (e) { console.warn(e.message); gl = null; return false; }
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; }); cv.addEventListener('webglcontextrestored', () => { try { preparerGL(); redimensionner(); reveiller(); } catch { arreter(); } });
      document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else reveiller(); }); }
    if (!marche) { marche = true; voile = 0; reveiller(); }
    return true;
  }
  function arreter() { marche = false; dort = 0; cancelAnimationFrame(raf); raf = 0; clearTimeout(boucle.tard); souris.dedans = false; if (gl && !gl.isContextLost()) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
  function regler(o) { Object.assign(reglage, o); reveiller(); }
  function pointeur(x, y, quand = performance.now()) { if (!marche || !sol) return; curseur(x, y, quand); souris.vif = temps; }
  function sortie() { souris.dedans = false; souris.x = souris.y = -1e4; }
  // Avance le temps sans dessiner (essais et aperçus).
  function avance(secondes) { for (let t = 0; t < secondes; t += 1 / 60) avancer(1 / 60); reveiller(); }
  function etat() { return { marche, boucle: !!raf, niveau, dpr, temps, flocons: flocons.length, grumeaux: grumeaux.length, bonshommes: bonshommes.map(b => ({ x: b.x, ecran: b.parts.map(q => [q.p[0], -q.p[1] * COS + q.p[2] * SIN, q.r]), complet: complet(b) && b.t > FINI + 1.6 })), moyenne, js: mesures.images ? mesures.js / mesures.images : 0, images: mesures.images, tas: [sol, ...rebords].filter(Boolean).map(t => ({ cle: t.cle || 'sol', volume: t.volume() })) }; }
  return { demarrer, arreter, regler, placer, pointeur, sortie, etat, avance, fixer(n) { fixeNiveau = n !== null; if (n !== null) { niveau = n; redimensionner(); reveiller(); } }, calcul: { Tas, versSol, prochainNiveau, NIVEAUX, bruit, COS, SIN } };
})();
if (typeof globalThis !== 'undefined') globalThis.Neige = Neige;
