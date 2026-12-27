// 3D-модели объектов. Каждая модель имеет радиус 1, настоящий размер задаёт app.js через масштаб группы.
import * as THREE from 'three';

export const shared = { uPx: { value: 900 }, uTime: { value: 0 }, low: false };

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.g = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(6.2832 * f());
  return f;
}
export const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function tempColor(T) {
  const t = Math.min(40000, Math.max(1000, T)) / 100, c = v => Math.min(1, Math.max(0, v));
  const r = t <= 66 ? 1 : c(1.292936 * Math.pow(t - 60, -.1332047));
  const g = t <= 66 ? c(.3900816 * Math.log(t) - .6318414) : c(1.1298909 * Math.pow(t - 60, -.0755148));
  const b = t >= 66 ? 1 : t <= 19 ? 0 : c(.5432068 * Math.log(t - 10) - 1.1962541);
  return new THREE.Color(r, g, b);
}

const NOISE = `
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ x+=vec3(61.3,47.9,83.1); vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float v=0.,a=.5; for(int i=0;i<4;i++){ v+=a*vn(p); p=p*2.03+3.1; a*=.5; } return v; }`;

// ───── точки: звёзды, облака газа, маленькие галактики ─────
// kind: 0 звезда, 1 мягкое облако, 2 крошечная галактика
export function pointsMaterial({ kind = 0, min = 1, max = 60, dark = false, opacity = 1, nearFade = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uPx: shared.uPx, uScale: { value: 1 }, uOp: { value: opacity }, uMin: { value: min }, uMax: { value: max } },
    vertexShader: `attribute float aSize; attribute vec3 aColor; attribute float aAlpha; varying vec4 vC; varying float vR;
      uniform float uPx,uScale,uOp,uMin,uMax;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        gl_Position.z=.99995*gl_Position.w; // без отсечения дальней плоскостью и всегда позади тел
        float s=aSize*uScale*uPx/max(-mv.z,1e-9); float a=clamp(s/uMin,.1,1.);
        ${nearFade ? 'a*=1.-smoothstep(uMax,uMax*4.,s);' : ''}
        gl_PointSize=clamp(s,uMin,uMax); vC=vec4(aColor,aAlpha*a*uOp); vR=fract(position.x*91.7+position.y*37.3)*3.1416; }`,
    fragmentShader: `varying vec4 vC; varying float vR;
      void main(){ vec2 p=gl_PointCoord*2.-1.; float a;
        ${kind === 2 ? 'float c=cos(vR),s=sin(vR); p=mat2(c,-s,s,c)*p; p.y*=1.+2.5*fract(vR*7.3); a=exp(-dot(p,p)*5.)+.8*exp(-dot(p,p)*40.);'
        : kind === 1 ? 'float d=dot(p,p); if(d>1.) discard; a=exp(-d*3.2)*(1.-d);'
        : 'float d=dot(p,p); if(d>1.) discard; a=exp(-d*3.)*(1.-d)+.6*exp(-d*22.);'}
        gl_FragColor=vec4(vC.rgb,vC.a*a); }`,
  });
}

export class Cloud {
  constructor() { this.p = []; this.s = []; this.c = []; this.a = []; }
  add(x, y, z, size, col, alpha = 1) { this.p.push(x, y, z); this.s.push(size); this.c.push(col.r, col.g, col.b); this.a.push(alpha); }
  build(opts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(this.s, 1));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(this.a, 1));
    const pts = new THREE.Points(g, pointsMaterial(opts));
    pts.frustumCulled = false; pts.renderOrder = opts?.dark ? 2 : 1;
    return pts;
  }
}
const col = h => new THREE.Color(h).convertLinearToSRGB();
const mix = (a, b, t) => a.clone().lerp(b, t);

let glowTex;
function glow(color, size, opacity = 1) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (let i = 0; i <= 20; i++) { const r = i / 20; g.addColorStop(r, `rgba(255,255,255,${(Math.exp(-r * r * 7) * (1 - r)).toFixed(4)})`); }
    x.fillStyle = g; x.fillRect(0, 0, 256, 256); glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.renderOrder = 1; return s;
}

// ───── шары с разрезом ─────
const SPHERE = new THREE.SphereGeometry(1, 72, 48);
const FACE = (() => { const g = new THREE.PlaneGeometry(1, 2); g.translate(.5, 0, 0); return g; })();
const V_SPH = 'varying vec3 vP,vN,vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';
const CUT = 'if(uCut>.5&&vP.x>0.&&vP.z>0.) discard;';

function ball(fragment, uniforms, layers) {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
  const u = { uCut: { value: 0 }, uTime: shared.uTime, ...uniforms };
  const body = new THREE.Mesh(SPHERE, new THREE.ShaderMaterial({ uniforms: u, vertexShader: V_SPH, fragmentShader: `varying vec3 vP,vN,vV; uniform float uCut,uTime; ${shared.low ? NOISE.replace('i<4', 'i<3').replace('return v;', 'return v*1.07;') : NOISE} ${fragment}` }));
  spin.add(body);
  const faces = new THREE.Group(); faces.visible = false; spin.add(faces);
  if (layers?.[0]?.[1]) {
    const R = [], C = []; for (let i = 0; i < 4; i++) { const l = layers[Math.min(i, layers.length - 1)]; R.push(l[1]); C.push(col(l[2])); }
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uR: { value: R }, uC: { value: C }, uTime: shared.uTime },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vP; uniform float uR[4]; uniform vec3 uC[4]; uniform float uTime; ${NOISE}
        void main(){ float r=length(vP); if(r>1.) discard; int k=3; if(r<uR[0]) k=0; else if(r<uR[1]) k=1; else if(r<uR[2]) k=2;
          vec3 c=k==0?uC[0]:k==1?uC[1]:k==2?uC[2]:uC[3]; float in0=k==0?0.:k==1?uR[0]:k==2?uR[1]:uR[2];
          c*=.82+.3*fbm(vP*9.+uTime*.05); c*=.72+.28*smoothstep(0.,.025,r-in0+(k==0?1.:0.)); gl_FragColor=vec4(c,1.); }` });
    const a = new THREE.Mesh(FACE, m), b = new THREE.Mesh(FACE, m); b.rotation.y = -Math.PI / 2; faces.add(a, b);
  }
  return { group: g, spin, u, faces, speed: .05 };
}

function finish(b, halo) {
  let cut = false;
  return {
    group: b.group, canCut: b.faces.children.length > 0,
    update(dt) { if (!cut) b.spin.rotation.y += dt * b.speed; b.tick?.(); },
    cut(on, camDir) {
      cut = on; if (b.ring) b.ring.visible = !on; b.u.uCut.value = on ? 1 : 0; b.faces.visible = on; if (halo) halo.visible = !on;
      if (on) { const inv = camDir.clone().applyQuaternion(b.group.quaternion.clone().invert()); b.spin.rotation.y = Math.atan2(inv.x, inv.z) - Math.PI / 4; }
    }, setSun: v => { if (b.u.uSun) b.u.uSun.value.copy(v); if (b.ring) b.ring.material.uniforms.uSunL.value.copy(v).applyQuaternion(b.group.quaternion.clone().invert()); },
  };
}

export function star(o) {
  const c = tempColor(o.T), big = o.r > 1e-6;
  const b = ball(`uniform vec3 uCol; uniform float uGr; void main(){ ${CUT}
      float n=fbm(vP*uGr+vec3(0.,uTime*.04,uTime*.03)), m=fbm(vP*uGr*.35-uTime*.02); float mu=max(dot(vN,vV),0.);
      vec3 c=uCol*(.42+.6*n+.25*m); c=mix(c*.6,c*1.12+.04,pow(mu,.6)); c-=smoothstep(.68,.8,fbm(vP*3.1+7.))*.35; c+=uCol*pow(1.-mu,3.)*.5;
      gl_FragColor=vec4(c,1.); }`, { uCol: { value: c.r < 1 ? new THREE.Color(c.r ** 1.6, c.g ** .9, 1) : new THREE.Color(1, c.g ** 2.3, c.b ** 2.4) }, uGr: { value: big ? 5 : 14 } }, o.layers);
  const h = glow(c, 4.6, .85); h.userData.o = .85; b.group.add(h);
  if (o.r < 1e-9) b.speed = .3;
  return finish(b, h);
}

const CRATER = `
float cr(vec3 p){ vec3 i=floor(p-.5); float v=0.; for(int k=0;k<8;k++){ vec3 g=i+vec3(float(k&1),float((k>>1)&1),float(k>>2)); vec3 q=g+.5+.45*(vec3(h3(g+61.),h3(g+93.7),h3(g+127.3))-.5); float r=.16+.26*h3(g+171.1), d=length(p-q)/r; v+=smoothstep(.75,1.,d)*smoothstep(1.35,1.,d)*.6-smoothstep(.95,.6,d)*.42; } return v; }`;
const AIR = { venus: 1, mars: .35, jupiter: .6, saturn: .5, uranus: 1, neptune: 1, titan: 1.4, ocean: 1, gas: .8, hotgas: 0, blue: 1 };
export function planet(o) {
  const S = {
    moon: 'float n=fbm(p*2.2), d=fbm(p*11.); c=uTint*(.52+.5*d+.22*n)*(1.-.38*smoothstep(.5,.64,n)); c*=1.+.42*cr(p*4.)+.3*cr(p*10.+7.); ',
    icy: `float n=fbm(p*3.), v=abs(fbm(p*3.4+9.)-.5), w=abs(fbm(p*6.+3.)-.5); c=uTint*(.78+.35*n); c=mix(c,${o.id === 'europa' ? 'vec3(.55,.33,.22)' : 'vec3(.5,.66,.82)'}*uTint,(smoothstep(.022,.0,v)+.6*smoothstep(.016,.0,w))*.62); `,
    venus: 'float n=fbm(p*vec3(1.6,4.5,1.6)+fbm(p*3.+uTime*.01)*1.3); c=mix(vec3(.72,.52,.28),vec3(1.,.93,.74),smoothstep(.22,.72,n)); ',
    mars: 'float n=fbm(p*2.1+4.), d=fbm(p*9.); c=mix(vec3(.42,.2,.12),vec3(.86,.47,.27),smoothstep(.32,.62,n+.25*d-.1)); c*=.85+.3*d+.16*cr(p*7.); c=mix(c,vec3(.97,.95,.93),smoothstep(.965,.985,abs(p.y)+.03*d)); ',
    jupiter: 'float y=p.y+.035*(fbm(p*vec3(5.,14.,5.)+uTime*.006)-.5); float s=.5+.5*sin(y*21.+1.2*sin(y*9.)); c=mix(vec3(.63,.41,.28),vec3(.95,.87,.76),smoothstep(.2,.75,s)); c=mix(c,vec3(.6,.55,.52),smoothstep(.72,.95,abs(p.y))*.7); c*=.8+.38*fbm(p*vec3(6.,26.,6.)+uTime*.01); vec2 g=vec2(atan(p.z,p.x)*.93,p.y+.37)/vec2(.27,.125); float e2=dot(g,g); c=mix(c,vec3(.9,.8,.7),smoothstep(1.9,1.,e2)*.7); c=mix(c,vec3(.78,.33,.2),smoothstep(1.,.55,e2)); ',
    saturn: 'float y=p.y+.02*fbm(p*vec3(3.,9.,3.)); float s=.5+.5*sin(y*17.+sin(y*7.)); c=mix(vec3(.76,.62,.42),vec3(.97,.89,.68),s); c*=.92+.14*fbm(p*vec3(4.,24.,4.)); ',
    uranus: 'c=mix(vec3(.58,.84,.88),vec3(.76,.93,.94),smoothstep(-.2,1.,p.y)); c*=.97+.06*fbm(p*vec3(2.,9.,2.)); ',
    neptune: 'float n=fbm(p*vec3(2.,9.,2.)+uTime*.01), w=fbm(p*vec3(3.,22.,3.)+5.); c=uTint*(.62+.55*n); c=mix(c,vec3(1.),smoothstep(.62,.75,w)*.45); ',
    pluto: 'float n=fbm(p*2.4), d=fbm(p*10.); c=mix(vec3(.4,.24,.17),vec3(.88,.76,.62),smoothstep(.3,.62,n+.2*d)); vec3 q=normalize(p)-normalize(vec3(.75,.1,.65)); float t=length(q*vec3(1.,.85,1.))-.42-.08*d; c=mix(c,vec3(.97,.93,.86),smoothstep(.03,-.03,t)); ',
    io: 'float n=fbm(p*3.), d=fbm(p*8.+2.), k=cr(p*4.5); c=mix(vec3(.93,.8,.32),vec3(.97,.93,.72),n); c=mix(c,vec3(.72,.38,.14),smoothstep(.55,.72,d)); c=mix(c,vec3(.13,.09,.07),smoothstep(-.22,-.38,k)); ',
    titan: 'c=vec3(.89,.6,.25)*(.93+.12*fbm(p*vec3(1.5,5.,1.5))); ',
    hotgas: 'float y=p.y*7.+fbm(p*vec3(2.,7.,2.)+uTime*.015)*2.; float s=sin(y)*.5+.5; c=mix(vec3(.34,.12,.1),vec3(.72,.38,.24),s); c*=.8+.4*fbm(p*vec3(4.,18.,4.)); e=vec3(.8,.22,.06)*(.12+.3*(1.-s)*fbm(p*5.)); ',
    rock: 'float n=fbm(p*2.6), d=fbm(p*9.); c=mix(vec3(.28,.16,.12),vec3(.68,.42,.29),n+.3*d-.1); ',
    ocean: 'float n=fbm(p*2.2), w=fbm(p*4.+vec3(uTime*.01)); c=mix(vec3(.05,.16,.28),vec3(.36,.27,.2),smoothstep(.5,.56,n)); c=mix(c,vec3(.88,.8,.76),smoothstep(.55,.75,w)); ',
    lava: 'float n=fbm(p*3.), v=abs(fbm(p*5.+uTime*.01)-.47); c=mix(vec3(.09,.05,.05),vec3(.24,.12,.1),n); e=vec3(1.,.36,.06)*smoothstep(.07,.0,v)*1.4+vec3(1.,.22,.02)*smoothstep(.5,.7,n)*.8; ',
    gas: 'float y=p.y*7.+fbm(p*vec3(2.,7.,2.)+uTime*.01)*1.8; float s=sin(y)*.5+.5; c=mix(vec3(.55,.36,.25),vec3(.92,.78,.6),s); c*=.85+.3*fbm(p*vec3(4.,18.,4.)); ',
    blue: 'float y=p.y*6.+fbm(p*vec3(2.,6.,2.)+uTime*.02)*2.2; float s=sin(y)*.5+.5; c=mix(vec3(.06,.2,.55),vec3(.45,.68,.95),s); c*=.85+.3*fbm(p*vec3(5.,16.,5.)); ',
  }[o.look];
  const b = ball(`uniform vec3 uSun,uTint; uniform float uAir; ${/cr\(/.test(S) ? CRATER : ''} void main(){ ${CUT} vec3 p=vP,c,e=vec3(0.); ${S}
      float l=max(dot(vN,normalize((viewMatrix*vec4(uSun,0.)).xyz)),0.); float mu=max(dot(vN,vV),0.);
      c=c*(.05+1.15*l)+e; c+=vec3(.45,.6,.9)*pow(1.-mu,3.5)*l*.6*uAir; gl_FragColor=vec4(c,1.); }`, { uSun: { value: new THREE.Vector3(1, 0, 0) }, uTint: { value: col(o.tint || '#cfd9e2') }, uAir: { value: AIR[o.look] || 0 } }, o.layers);
  if (o.look === 'saturn' || o.look === 'uranus') { // кольца: тень планеты падает на них
    const sat = o.look === 'saturn';
    b.ring = new THREE.Mesh(new THREE.RingGeometry(sat ? 1.2 : 1.6, sat ? 2.3 : 2.02, 128, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uSunL: { value: new THREE.Vector3(1, 0, 0) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=vec3(position.x,0.,position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.); }',
      fragmentShader: `varying vec3 vP; uniform vec3 uSunL; float n1(float x){ float i=floor(x),f=fract(x); return mix(fract(sin(i*12.99)*4375.5),fract(sin((i+1.)*12.99)*4375.5),f); }
        void main(){ float r=length(vP), a, w=fwidth(r), g=.5+(n1(r*46.)-.5)*.6*clamp(1.4-w*46.,0.,1.)+(n1(r*130.)-.5)*.5*clamp(1.4-w*130.,0.,1.); ${sat ? 'a=.16*smoothstep(1.235,1.3,r)+.72*smoothstep(1.51,1.54,r); a*=1.-.96*smoothstep(1.945,1.955,r)*smoothstep(2.03,2.02,r); a*=1.-.3*step(2.02,r); a*=smoothstep(2.275,2.265,r)*(1.-.8*smoothstep(2.21,2.212,r)*smoothstep(2.22,2.218,r)); a*=.7+.45*g;' : 'a=.4*smoothstep(1.995,2.,r)*smoothstep(2.012,2.007,r)+.12*smoothstep(1.75,1.754,r)*smoothstep(1.762,1.758,r);'}
          float t=dot(vP,uSunL); vec3 q=vP-uSunL*t; float sh=t<0.?smoothstep(.97,1.02,length(q)):1.; vec3 c=${sat ? 'mix(vec3(.62,.53,.42),vec3(.96,.88,.74),g)' : 'vec3(.6,.66,.7)'}*(.08+.92*sh); gl_FragColor=vec4(c,a); }` }));
    b.ring.renderOrder = 2; b.group.add(b.ring);
  }
  return finish(b);
}

export function earth(o) {
  const tex = new THREE.TextureLoader().load(window.PV_EARTH || '../vendor/earth.jpg'); tex.anisotropy = 4;
  const b = ball(`uniform sampler2D uTex; uniform vec3 uSun; void main(){ ${CUT} vec3 p=normalize(vP);
      vec2 uv=vec2(atan(p.z,-p.x)/6.28318+.5,0.); uv.x=fract(atan(p.z,-p.x)/6.2831853+1.); uv.y=asin(clamp(p.y,-1.,1.))/3.14159265+.5;
      vec3 c=textureLod(uTex,uv,0.).rgb; float cl=smoothstep(.52,.72,fbm(p*4.+vec3(uTime*.006,0.,0.))); c=mix(c*1.15,vec3(1.),cl*.6);
      float l=max(dot(vN,normalize((viewMatrix*vec4(uSun,0.)).xyz)),0.), mu=max(dot(vN,vV),0.);
      c*=.05+1.2*l; c+=vec3(.3,.55,1.)*pow(1.-mu,3.)*l*.9; gl_FragColor=vec4(c,1.); }`, { uTex: { value: tex }, uSun: { value: new THREE.Vector3(1, 0, 0) } }, o.layers);
  const h = glow(new THREE.Color(.25, .5, 1), 2.7, .35); h.userData.o = .35; b.group.add(h);
  return finish(b, h);
}

export function pulsar(o) {
  const mag = o.look === 'magnetar';
  const b = ball(`uniform vec3 uCol; void main(){ ${CUT} float n=fbm(vP*8.); float cap=smoothstep(.86,.97,abs(dot(normalize(vP),normalize(vec3(.6,1.,0.))))); float mu=max(dot(vN,vV),0.);
      vec3 c=uCol*(.55+.6*n)*(.5+.6*mu)+vec3(1.)*cap; gl_FragColor=vec4(c,1.); }`, { uCol: { value: mag ? new THREE.Color(.75, .55, 1) : new THREE.Color(.6, .78, 1) } }, o.layers);
  const h = glow(b.u.uCol.value, 5, .7); h.userData.o = .7; b.group.add(h); b.speed = mag ? .6 : 2.2;
  const axis = new THREE.Vector3(.6, 1, 0).normalize(), R = rng(5), cl = new Cloud(), cc = mag ? col('#b48cff') : col('#8fd0ff');
  for (let i = 0; i < 900; i++) { const t = 1 + R() * 8, s = i % 2 ? 1 : -1, w = .02 + t * .045; cl.add(axis.x * t * s + R.g() * w, axis.y * t * s + R.g() * w, R.g() * w, .35 + t * .07, cc, .1 * (1 - t / 9.5)); }
  const beam = cl.build({ kind: 1, min: 1, max: 90 }); b.spin.add(beam);
  const pts = [];
  for (let k = 0; k < 10; k++) { // силовые линии магнитного поля
    const ph = k / 10 * 6.2832, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis); let prev = null;
    for (let i = 0; i <= 48; i++) { const th = .45 + (Math.PI - .9) * i / 48, r = 5.2 * Math.sin(th) ** 2; const v = new THREE.Vector3(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph)).applyQuaternion(q); if (prev) pts.push(prev, v); prev = v; }
  }
  b.spin.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: mag ? 0xa06bff : 0x4f8fd8, transparent: true, opacity: mag ? .5 : .22, blending: THREE.AdditiveBlending, depthWrite: false })));
  const f = finish(b, h); f.clouds = [beam]; return f;
}

// ───── чёрная дыра: луч света шагает мимо массы и загибается ─────
export function blackhole(o, low) {
  const g = new THREE.Group(), q = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uCam: { value: new THREE.Vector3() }, uInv: { value: new THREE.Matrix4() }, uTime: shared.uTime },
    vertexShader: 'uniform mat4 uInv; varying vec3 vL; void main(){ vec4 w=modelMatrix*vec4(position,1.); vL=(uInv*w).xyz*6.; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 uCam; uniform float uTime; varying vec3 vL; ${NOISE}
      vec4 disk(vec3 p,vec3 v){ float r=length(p.xz); if(r<3.||r>11.5) return vec4(0.);
        float w=2.2/pow(r,1.5), an=atan(p.z,p.x)+uTime*w; float n=fbm(vec3(cos(an)*r*1.1,sin(an)*r*1.1,r*2.2));
        float f=pow(3./r,1.7)*smoothstep(3.,3.5,r)*smoothstep(11.5,7.,r); vec3 t=normalize(vec3(p.z,0.,-p.x)); float be=.7/sqrt(r-1.); float D=pow(1./(1.+dot(t,v)*be),3.);
        vec3 c=mix(vec3(1.,.32,.06),vec3(1.,.86,.62),clamp(f*1.5*D,0.,1.)); return vec4(c*f*(.45+1.25*n)*D*2.1,clamp(f*2.2,0.,.92)); }
      void main(){ vec3 v=normalize(vL-uCam),p=uCam; float b=dot(p,v),d2=dot(p,p)-b*b; if(d2>196.) discard;
        if(dot(p,p)>225.) p+=v*(-b-sqrt(225.-d2)); vec3 h=cross(p,v); float h2=dot(h,h); vec4 a=vec4(0.); bool hole=false;
        for(int i=0;i<${low ? 90 : 150};i++){ float r=length(p); if(r<1.02){ hole=true; break; } if(r>15.2&&dot(p,v)>0.) break; float dt=clamp(r*.09,.05,.7);
          vec3 q=p; v+=-1.5*h2*p/pow(r,5.)*dt; p+=v*dt;
          if(q.y*p.y<0.){ vec3 x=mix(q,p,q.y/(q.y-p.y)); vec4 c=disk(x,normalize(v)); a.rgb+=(1.-a.a)*c.rgb; a.a+=(1.-a.a)*c.a; if(a.a>.97) break; } }
        if(hole) a.a=1.; gl_FragColor=vec4(a.rgb,a.a); }`,
  }));
  q.frustumCulled = false; q.renderOrder = 3; g.add(q);
  const m = { group: g, canCut: false, clouds: [], update(dt, cam) {
    g.updateMatrixWorld(); q.quaternion.copy(g.quaternion).invert().multiply(cam.quaternion);
    q.material.uniforms.uInv.value.copy(g.matrixWorld).invert(); q.material.uniforms.uCam.value.copy(cam.position).applyMatrix4(q.material.uniforms.uInv.value).multiplyScalar(6);
  }, cut() { }, setSun() { } };
  if (o.look === 'jet') {
    const R = rng(9), c = new Cloud(), a = col('#7fb4ff');
    for (let i = 0; i < 700; i++) { const t = .4 + R() * 11, s = i % 2 ? 1 : -1, w = .03 + t * .035; c.add(R.g() * w, t * s, R.g() * w, .3 + t * .07, a, .11 * (1 - t / 12)); }
    const j = c.build({ kind: 1, max: 90 }); g.add(j); m.clouds.push(j);
  }
  return m;
}

// ───── облака: туманности, скопления, галактики ─────
const cloudModel = (...clouds) => { const g = new THREE.Group(); g.add(...clouds); return { group: g, clouds: clouds.filter(c => c.isPoints), canCut: false, update() { }, cut() { }, setSun() { } }; };

function noise3(R) { // плавный шум для клочковатых облаков
  const w = Array.from({ length: 9 }, (_, i) => { const f = 1.6 + i * .9; return [R.g() * f, R.g() * f, R.g() * f, R() * 6.3, 1 / (1 + i * .45)]; });
  return (x, y, z) => { let v = 0; for (const a of w) v += a[4] * Math.sin(a[0] * x + a[1] * y + a[2] * z + a[3]); return v / 3; };
}

export function nebula(o) {
  const R = rng(hash(o.id)), C = o.colors.map(col), gas = new Cloud(), dark = new Cloud(), st = new Cloud(), n = noise3(R), white = new THREE.Color(1, 1, 1);
  const stars = (k, spread, size = .02) => { for (let i = 0; i < k; i++) st.add(R.g() * spread, R.g() * spread, R.g() * spread, size * (.4 + R() * R() * 2.5), tempColor(4000 + R() * 18000), .9); };
  if (o.look === 'cloud') {
    for (let i = 0, k = 0; k < 850 && i < 9000; i++) { const x = R.g() * .42, y = R.g() * .34, z = R.g() * .34, v = n(x * 1.6, y * 1.6, z * 1.6); const r = Math.hypot(x, y, z); if (v < -.25 + r * .35 && r > .17) continue; k++; gas.add(x, y, z, .16 + R() * .24, mix(mix(C[0], C[1], Math.min(1, Math.max(0, .5 + n(y * 2, z, x) * .9))), C[2], Math.exp(-r * r * 14)), .045 + .04 * Math.max(0, v) + .04 * Math.exp(-r * 5)); }
    for (let i = 0; i < 110; i++) { const x = R.g() * .4, y = R.g() * .3; if (n(x * 2.2, y * 2.2, 3) > .1) dark.add(x, y, R() * .3, .1 + R() * .16, new THREE.Color(.03, .015, .03), .3); }
    stars(260, .33); for (let i = 0; i < 4; i++) st.add([.02, -.02, .015, -.012][i], [.016, .012, -.02, -.017][i], 0, .035, white, 1);
  } else if (o.look === 'pillars') {
    for (let i = 0; i < 520; i++) { const x = R.g() * .6, y = R.g() * .6, z = -.25 + R.g() * .18; gas.add(x, y, z, .35 + R() * .35, mix(C[0], C[2], R()), .035 + .03 * Math.max(0, n(x, y, z))); }
    [[-.42, .78, .15], [.05, .34, .11], [.4, .02, .1]].forEach(([px, top, w], j) => {
      for (let i = 0; i < 620; i++) { const t = R(), y = -.95 + (top + .95) * t, wd = w * (1.25 - .55 * t) * (1 + .35 * n(j, y * 2.5, 0)), a = R() * 6.28, q = Math.sqrt(R()) * wd, x = px + .1 * Math.sin(y * 3 + j) + Math.cos(a) * q;
        dark.add(x, y, Math.sin(a) * q, .12 + R() * .1, mix(new THREE.Color(.13, .06, .03), C[1], Math.max(0, q / wd - .55) * .75 + (t > .93 ? .3 : 0)), .5); }
      st.add(px + .1 * Math.sin(top * 3 + j), top, .12, .07, new THREE.Color(1, .75, .6), 1);
    }); stars(170, .6, .015);
  } else if (o.look === 'dark') {
    for (let i = 0; i < 560; i++) { const x = R.g() * .8, y = R.g() * .75, z = -.35 + R.g() * .08; gas.add(x, y, z, .32 + R() * .3, mix(C[0], R() < .5 ? C[1] : C[2], R()), .06 + .04 * n(x * 3, y, z)); }
    const blob = (cx, cy, rx, ry, rot, k) => { for (let i = 0; i < k; i++) { const a = R() * 6.28, q = Math.sqrt(R()), x = Math.cos(a) * q * rx, y = Math.sin(a) * q * ry, c = Math.cos(rot), s = Math.sin(rot); dark.add(cx + x * c - y * s, cy + x * s + y * c, R.g() * .05, .1 + R() * .07, new THREE.Color(.045, .018, .025), .55); } };
    blob(0, -.95, 1.1, .32, 0, 420); blob(-.1, -.45, .24, .55, -.12, 420); blob(.0, .12, .25, .24, -.2, 280); blob(.27, .03, .25, .11, -.45, 200); blob(-.1, .34, .035, .08, .25, 26);
    stars(120, .7, .014);
  } else if (o.look === 'ring') {
    for (let i = 0; i < 1300; i++) { const a = R() * 6.2832, q = .62 + R.g() * .1, k = 1 + .12 * Math.sin(a * 2 + 1); const t = (q - .42) / .4;
      gas.add(Math.cos(a) * q * k, Math.sin(a) * q * .84, R.g() * .22, .12 + R() * .12, mix(C[0], C[1], Math.min(1, Math.max(0, t + R.g() * .12))), .075); }
    for (let i = 0; i < 260; i++) { const a = R() * 6.28, q = Math.sqrt(R()) * .5; gas.add(Math.cos(a) * q, Math.sin(a) * q * .84, R.g() * .3, .25, C[0], .045); }
    for (let i = 0; i < 260; i++) { const a = R() * 6.28, q = .85 + R() * .25; gas.add(Math.cos(a) * q, Math.sin(a) * q * .9, R.g() * .2, .25, C[1], .025); }
    st.add(0, 0, 0, .05, new THREE.Color(.8, .9, 1), 1);
  } else if (o.look === 'lobes') {
    for (let i = 0; i < 1100; i++) { const s = i % 2 ? 1 : -1, u = R() * 2 - 1, a = R() * 6.28, q = Math.sqrt(1 - u * u) * .4 * (1 + .1 * n(u * 3, a, s)); gas.add(Math.cos(a) * q, s * .47 + u * .45, Math.sin(a) * q, .09 + R() * .1, mix(C[0], C[1], R()), .085); }
    for (let i = 0; i < 220; i++) { const a = R() * 6.28, q = .15 + R() * .6; gas.add(Math.cos(a) * q, R.g() * .02, Math.sin(a) * q, .1, C[2], .05); }
    st.add(0, 0, 0, .22, white, 1);
  } else { // остаток сверхновой: волокна на оболочке
    for (let k = 0; k < 95; k++) { let th = Math.acos(2 * R() - 1), ph = R() * 6.28; const c = mix(C[R() < .65 ? 0 : 2], C[1], R() * .4), q = .68 + R() * .27, dt = R.g() * .035, dp = R.g() * .06;
      for (let i = 0; i < 22; i++) { th += dt + R.g() * .015; ph += dp + R.g() * .02; gas.add(q * Math.sin(th) * Math.cos(ph), q * Math.cos(th) * .85, q * Math.sin(th) * Math.sin(ph), .035 + R() * .05, c, .2); } }
    for (let i = 0; i < 330; i++) gas.add(R.g() * .28, R.g() * .24, R.g() * .28, .3, C[1], .035);
    st.add(0, 0, 0, .05, white, 1); stars(60, .7, .012);
  }
  const L = [gas.build({ kind: 1, max: 220, nearFade: true })]; if (dark.p.length) L.push(dark.build({ kind: 1, max: 120, dark: true })); L.push(st.build({ min: 1, max: 40 })); L[L.length - 1].renderOrder = 3;
  return cloudModel(...L);
}

export function cluster(o) {
  const R = rng(hash(o.id)), c = new Cloud(), L = [];
  if (o.look === 'open') {
    for (let i = 0; i < 420; i++) c.add(R.g() * .4, R.g() * .4, R.g() * .4, .012 + R() * .012, tempColor(3500 + R() * 5000), .8);
    const gas = new Cloud();
    [[0, 0], [.32, -.05], [-.25, .16], [-.3, -.12], [-.12, .3], [.1, .24], [.36, .07]].forEach(([x, y], i) => { const z = R.g() * .15; c.add(x, y, z, i ? .1 : .14, new THREE.Color(.7, .84, 1), 1); for (let k = 0; k < 26; k++) gas.add(x + R.g() * .1, y + R.g() * .07, z + R.g() * .08, .22, col('#4f86e8'), .045); });
    L.push(gas.build({ kind: 1, max: 200 }));
  } else for (let i = 0; i < 14000; i++) { const u = R(), q = Math.min(1.1, .2 * Math.pow(u, .8) / Math.sqrt(1.0001 - u * u)), a = R() * 6.2832, z = 2 * R() - 1, s = Math.sqrt(1 - z * z); const giant = R() < .06; c.add(q * s * Math.cos(a), q * z, q * s * Math.sin(a), giant ? .012 : .0055, tempColor(giant ? 3900 : 4800 + R() * 3500), giant ? .9 : .5); }
  L.push(c.build({ min: 1, max: 40 })); return cloudModel(...L);
}

export function galaxyCloud(o, N) {
  const R = rng(hash(o.id)), C = o.colors.map(col), st = new Cloud(), gas = new Cloud(), dark = new Cloud();
  const sph = (k, w, flat, c, a = .5, cx = 0, cz = 0) => { for (let i = 0; i < k; i++) { const q = Math.abs(R.g()) ** 1.6 * w, u = 2 * R() - 1, f = R() * 6.2832, s = Math.sqrt(1 - u * u); st.add(cx + q * s * Math.cos(f), q * u * flat, cz + q * s * Math.sin(f), .004 + R() * .004, mix(c, C[1], R() * .25), a); } };
  const spiral = (k, arms, wind, scale = 1, cx = 0, cz = 0, bar = 0) => { for (let i = 0; i < k; i++) {
    const q = Math.min(1, .1 + -Math.log(1 - R() * .97) * .27), inArm = R() < .72, arm = Math.floor(R() * arms); let f = inArm ? arm / arms * 6.2832 + Math.log(q / .1) * wind + R.g() * (.16 + .1 * R()) : R() * 6.2832;
    const x = Math.cos(f) * q + R.g() * .012, z = Math.sin(f) * q + R.g() * .012, pink = inArm && R() < .035; const c = pink ? C[2] : mix(C[0], C[1], Math.min(1, q * 1.7) * (inArm ? 1 : .5));
    st.add(cx + x * scale, R.g() * .012 * scale, cz + z * scale, (pink ? .012 : .0035 + R() * .004) * scale, c, inArm ? .6 : .35);
    if (i % 26 === 0) gas.add(cx + x * scale, R.g() * .01 * scale, cz + z * scale, .13 * scale, c, inArm ? .05 : .03);
  } for (let i = 0; i < bar; i++) { const t = R.g() * .1, c = Math.cos(.5), s = Math.sin(.5), w = R.g() * .025; st.add(t * c - w * s, R.g() * .02, t * s + w * c, .005, C[0], .5); } };
  const core = (w, a = .1, cx = 0, cz = 0) => { for (let i = 0; i < 60; i++) gas.add(cx + R.g() * w * .4, R.g() * w * .3, cz + R.g() * w * .4, w * 1.5, C[0], a); };
  const L = o.look;
  if (L === 'spiral') { spiral(N * .85, o.arms, o.wind || 2.6, 1, 0, 0, o.bar || 0); sph(N * .15, .09, .7, C[0]); core(.1); if (o.companion) { sph(N * .1, .06, .9, C[0], .6, .95, .35); core(.07, .08, .95, .35); } }
  else if (L === 'elliptical') { sph(N, .3, .85, C[0], .45); core(.24, .06); }
  else if (L === 'sombrero') { sph(N * .55, .24, .72, C[0], .45); core(.2, .06); for (let i = 0; i < N * .45; i++) { const q = .25 + .7 * Math.sqrt(R()), f = R() * 6.2832; if (i % 3 === 0) gas.add(Math.cos(f) * q, 0, Math.sin(f) * q, .13, C[1], .035); st.add(Math.cos(f) * q, R.g() * .008, Math.sin(f) * q, .0055, mix(C[1], C[2], R()), .5); } for (let i = 0; i < 900; i++) { const f = R() * 6.2832, q = .82 + R.g() * .035; dark.add(Math.cos(f) * q, R.g() * .008, Math.sin(f) * q, .05, new THREE.Color(.1, .05, .03), .4); } }
  else if (L === 'dustlane') { sph(N, .3, .9, C[0], .45); core(.24, .06); for (let i = 0; i < 1000; i++) { const f = R() * 6.2832, q = .1 + R() * .42; dark.add(Math.cos(f) * q, .05 * Math.sin(f * 2) + R.g() * .018, Math.sin(f) * q, .07, new THREE.Color(.09, .045, .03), .4); if (i % 4 === 0) st.add(Math.cos(f) * q, .05 * Math.sin(f * 2) + R.g() * .03, Math.sin(f) * q, .012, C[2], .7); }
    for (let i = 0; i < 260; i++) { const t = .1 + R() * 1.1, s = i % 2 ? 1 : -1; gas.add(R.g() * t * .05, t * s, R.g() * t * .05, .12 + t * .08, C[2], .05); } }
  else if (L === 'merger') { spiral(N * .32, 2, 2.2, .32, -.12, 0); spiral(N * .32, 2, -2.2, .3, .14, .08); core(.07, .1, -.12, 0); core(.07, .1, .14, .08);
    for (let i = 0; i < N * .22; i++) { const t = R(), s = i % 2 ? 1 : -1, w = .015 + t * .03, a = t * 2.1; st.add(s * (.1 + Math.sin(a) * .75) + R.g() * w, R.g() * w + t * .12 * s, (1 - Math.cos(a)) * .55 - .1 + R.g() * w, .005, mix(C[0], C[1], t), .5); } for (let i = 0; i < 160; i++) gas.add(R.g() * .1, R.g() * .03, .04 + R.g() * .07, .08, C[2], .07); }
  else { const k = Array.from({ length: 16 }, () => [R.g() * .4, R.g() * .1, R.g() * .28, .05 + R() * .12]); for (let i = 0; i < N * .8; i++) { const b = k[Math.floor(R() * 16)], bar = R() < .45, c = R() < .04 ? C[2] : mix(C[0], C[1], R()); const x = bar ? R.g() * .33 : b[0] + R.g() * b[3], y = (bar ? 0 : b[1]) + R.g() * .05, z = bar ? R.g() * .1 : b[2] + R.g() * b[3]; st.add(x, y, z, .005 + R() * .005, c, .5); if (i % 40 === 0) gas.add(x, y, z, .18, c, .05); } }
  if (o.id !== 'milky-way') { st.s = st.s.map(v => v * 1.8); gas.a = gas.a.map(v => v * 2); }
  const out = [gas.build({ kind: 1, max: 200, nearFade: true }), st.build({ min: 1.4, max: 22 })]; if (dark.p.length) out.push(dark.build({ kind: 1, max: 90, dark: true }));
  return out;
}
export const galaxy = (o, low) => cloudModel(...galaxyCloud(o, low ? 7000 : 14000));

export function gcluster(o) {
  const R = rng(hash(o.id)), c = new Cloud(), web = o.look === 'web', warm = col('#ffdcae'), blue = col('#9fbcff');
  const S = .0075;
  if (web) { const n = Array.from({ length: 34 }, () => new THREE.Vector3(R.g() * .42, R.g() * .26, R.g() * .36)); n[0].set(0, 0, 0);
    for (let i = 0; i < 34; i++) { const near = n.map((v, j) => [v.distanceTo(n[i]), j]).sort((a, b) => a[0] - b[0]).slice(1, 4); for (const [d, j] of near) for (let k = 0; k < 60; k++) { const p = n[i].clone().lerp(n[j], R()); c.add(p.x + R.g() * .016, p.y + R.g() * .016, p.z + R.g() * .016, S * (.6 + R()), mix(warm, blue, R()), .8); } } }
  else { for (let i = 0; i < 1300; i++) { const q = Math.abs(R.g()) ** 1.3 * .4, u = 2 * R() - 1, f = R() * 6.2832, s = Math.sqrt(1 - u * u); c.add(q * s * Math.cos(f), q * u, q * s * Math.sin(f), .012 + R() * R() * .03, mix(warm, blue, R() * Math.min(1, q * 1.6)), .85); } if (o.id !== 'virgo') { c.add(.03, 0, 0, .09, warm, 1); c.add(-.05, .02, 0, .08, warm, 1); } }
  const gas = new Cloud(); for (let i = 0; i < 90; i++) gas.add(R.g() * .25, R.g() * .2, R.g() * .25, .5, col('#7a5cff'), .018);
  return cloudModel(gas.build({ kind: 1, max: 220 }), c.build({ kind: 2, min: 1.5, max: 46 }));
}

export function cmb() {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { uOp: { value: 1 } }, vertexShader: V_SPH,
    fragmentShader: `varying vec3 vP,vN,vV; uniform float uOp; ${NOISE} void main(){ float n=fbm(vP*9.)*.6+fbm(vP*26.)*.4; vec3 c=mix(vec3(.06,.16,.5),vec3(.95,.5,.16),smoothstep(.34,.62,n)); c=mix(c,vec3(.9,.86,.7),.35*(1.-abs(n-.48)*8.)*step(abs(n-.48),.125)); gl_FragColor=vec4(c,.62*uOp); }` });
  const g = new THREE.Group(); g.add(new THREE.Mesh(SPHERE, mat)); g.renderOrder = -1;
  return { group: g, clouds: [], canCut: false, mat, update() { }, cut() { }, setSun() { } };
}

export const BUILD = { star, planet, earth, pulsar, blackhole, nebula, cluster, galaxy, gcluster, cmb };
