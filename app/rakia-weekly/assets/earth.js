// The living Earth behind the newsletter (issue.js drives it). One WebGL2 quad draws the globe, its night lights, clouds,
// aurora, the stars and the round opening a story's picture appears in; a second pass draws points of light (the star,
// its tail, satellites, a rocket's path), and between them a pass for beams and trails. The canvas is see-through wherever nothing is drawn, so the page shows below.
//
//   var earth = Earth(canvas, { day, lights, clouds });   null when the browser can't
//   earth.ready.then(...); earth.size(width, height, scale); earth.draw(state)
window.Earth = function (canvas, maps) {
  var gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  var QUAD = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var SCENE = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uC;            // the globe's centre, pixels from the bottom left
uniform float uR, uPx;      // its radius; pixels to a CSS pixel
uniform vec2 uRes;
uniform mat3 uM;            // world to view
uniform vec3 uSun, uPin;
uniform float uT, uSky, uFront, uAur, uPulse, uStars;
uniform vec4 uIris;         // centre, radius, brightness of the rim
uniform vec4 uScrim;        // strength, from, to (share of the height), side share of the width (0: none)
uniform vec2 uDrift;
uniform sampler2D uDay, uLights, uClouds;
const vec3 BLUE=vec3(.129,.655,.784), TEAL=vec3(.184,.765,.733), GREEN=vec3(.208,.816,.604);
const float PI=3.14159265;
const vec3 MAG=vec3(-.1475,.9877,.0522);   // the magnetic pole the aurora circles

float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .55*vn(p)+.3*vn(p*2.1+7.)+.15*vn(p*4.3+3.);}

vec3 sky(vec2 px){
  vec3 c=vec3(0.);
  for(int k=0;k<2;k++){
    float s=k==0?26.:58.; vec2 q=(px/uPx+uDrift*(k==0?1.:.45))/s, i=floor(q), f=fract(q)-.5;
    float r=h1(i+float(k)*31.7); if(r<.62)continue;
    vec2 at=(vec2(h1(i+3.1),h1(i+8.7))-.5)*.8; float d=length(f-at)*s;
    float tw=.65+.35*sin(uT*(.6+2.*h1(i+1.3))+r*40.);
    float m=k==0?.42:.95;
    c+=mix(vec3(.75,.9,1.),vec3(1.),h1(i+5.))*exp(-d*d*(k==0?2.6:1.3))*m*tw*smoothstep(.62,1.,r);
  }
  return c*uStars;
}

// curtains of light standing on the oval around the magnetic pole
vec3 aurora(vec2 q,float r){
  const float TOP=1.115; if(r>TOP||uAur<.01)return vec3(0.);
  float zt=sqrt(TOP*TOP-r*r), zb=r<1.?sqrt(1.-r*r):-zt;
  vec3 mid=vec3(q,r<1.?.5*(zt+zb):0.)*uM; float ml=dot(normalize(mid),MAG);
  if(r<1.&&(ml<.78||ml>.985))return vec3(0.);
  float N=r<1.?14.:30.; float st=(zt-zb)/N, z=zt-st*fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588*floor(mod(uT*30.,64.)),vec2(.06711056,.00583715)))); vec3 sum=vec3(0.);
  for(float i=0.;i<30.;i++){
    if(i>=N)break;
    vec3 p=vec3(q,z)*uM; float a=length(p); z-=st; vec3 n=p/a; float h=(a-1.)/(TOP-1.);
    float m=dot(n,MAG); float lo=atan(n.x,n.z);
    float bend=.017*sin(lo*5.+uT*.11)+.011*sin(lo*13.-uT*.17);
    float band=exp(-pow((m-.915+bend)/.011,2.))+.5*exp(-pow((m-.885-bend*1.6)/.007,2.));
    if(band<.02)continue;
    float ray=vn(vec2(lo*70.+3.*vn(vec2(lo*16.,uT*.25)),uT*.5)), slow=vn(vec2(lo*4.-uT*.05,uT*.08));
    float up=smoothstep(0.,.07,h)*exp(-h*(2.6+3.*(1.-ray)));
    sum+=mix(GREEN*vec3(.75,1.1,.8),BLUE*vec3(.8,.75,1.25),clamp(h*1.7,0.,1.))*band*up*(.25+1.1*ray*ray)*(.15+1.25*slow);
  }
  return sum*min(st,.1)*17.*uAur*(1.-.75*smoothstep(-.1,.45,dot(normalize(mid),uSun)));
}

vec4 globe(vec2 q,float r,vec2 px){
  vec3 lim=vec3(q/max(r,1e-4),0.)*uM; float lit=dot(lim,uSun);
  vec3 air=mix(BLUE,GREEN,smoothstep(-.9,.9,q.x/max(r,1e-4)*-.8+q.y/max(r,1e-4)*.35));
  float on=smoothstep(-.35,.55,lit), aa=1.5/uR;
  vec3 c=vec3(0.); float A=0.;
  if(r<1.+aa){
    float z=sqrt(max(0.,1.-min(1.,r*r))); vec3 v=vec3(q,z), w=v*uM;
    vec2 uv=vec2(atan(w.x,w.z)/(2.*PI)+.5,.5-asin(clamp(w.y,-1.,1.))/PI);
    float px1=1./uR/max(z,.12);                                     // radians to a pixel
    #define MAP(t,w0,u) textureLod(t,u,max(0.,log2(px1*w0/(2.*PI)))).r
    float mu=dot(w,uSun), day=smoothstep(-.06,.3,mu);
    float g=MAP(uDay,2048.,uv), land=smoothstep(.055,.16,g);
    vec2 cuv=uv+vec2(uT*.00022,0.);
    float cl=smoothstep(.12,.9,MAP(uClouds,1536.,cuv)), sh=smoothstep(.12,.9,MAP(uClouds,1536.,cuv+vec2(.0035,.002)));
    vec3 ground=mix(vec3(.010,.055,.078),vec3(.90,1.,.99),pow(g,.80));
    ground*=1.-.45*sh*day;
    vec3 sunlit=mix(ground,vec3(.95,1.,1.),cl*.78)*(.05+1.12*pow(max(mu,0.),.62));
    float glint=pow(max(0.,dot(reflect(-(uM*uSun),v),vec3(0.,0.,1.))),26.)*(1.-land)*(1.-cl);
    sunlit+=vec3(.55,.8,.85)*glint*.55*day;
    float L=MAP(uLights,3072.,uv);
    L+=.6*textureLod(uLights,uv,max(3.2,log2(px1*3072./(2.*PI))+2.6)).r;   // their glow on the haze
    vec3 lamp=mix(TEAL,GREEN,smoothstep(.1,.7,L))*L*1.5+vec3(.9,1.,.95)*pow(L,2.4)*1.3;
    vec3 night=vec3(.012,.026,.034)+vec3(.05,.105,.125)*pow(g,.7)*land+vec3(.03,.05,.055)*cl;
    night+=lamp*(1.-.65*cl);
    c=mix(night,sunlit,day);
    c+=TEAL*exp(-pow((mu-.03)/.10,2.))*.10;                         // dusk
    float f=pow(1.-z,2.6);
    c+=air*f*(.10+1.05*on);
    if(uPulse>0.){
      float a=acos(clamp(dot(w,uPin),-1.,1.));
      for(int k=0;k<2;k++){float t=fract(uT/3.4+float(k)*.5), rr=.03+.30*t*(1.4-.4*t);
        c+=GREEN*exp(-pow((a-rr)/(.0035+.006*t),2.))*pow(1.-t,1.5)*1.1*uPulse;}
      c+=GREEN*exp(-a*a*900.)*.5*uPulse;
    }
    A=1.-smoothstep(1.-aa,1.+aa,r); c*=A;
  }
  float d=max(0.,r-1.);
  vec3 halo=air*(exp(-d*34.)*.75+exp(-d*9.)*.28)*(.05+on*on)*step(1.-aa,r);
  halo+=vec3(.85,1.,.98)*exp(-abs(r-1.)*uR/uPx/1.3)*(.06+1.1*on*on)*.8;      // the bright line of the air itself
  c+=halo*(r<1.-aa?0.:1.);
  c+=aurora(q,r);
  return vec4(c,A);
}

void main(){
  vec2 px=gl_FragCoord.xy; vec2 n=px/uRes; vec3 c=vec3(0.); float a=uSky;
  float d=length(px-uIris.xy), hole=0.;
  float an=atan(px.y-uIris.y,px.x-uIris.x);
  vec2 to=(px-uIris.xy)/max(d,.001);                                // the edge flows like a curtain of light
  float rad=uIris.z*(1.+.035*sin(an*3.+uT*1.3)+.24*(vn(to*1.7+vec2(uT*.5,7.))-.5)+.07*(vn(to*6.+vec2(3.,uT*.9))-.5));
  if(uIris.z>0.)hole=smoothstep(rad,rad-2.*uPx-.05*uIris.z,d);
  bool open=hole>.999;
  if(!open&&uStars>0.)c=sky(px);
  vec2 q=(px-uC)/uR; float r=length(q);
  if(!open&&uFront<.5&&r<1.6&&uR>1.){vec4 g=globe(q,r,px);c=c*(1.-g.a)+g.rgb;a=max(a,g.a);}
  c*=1.-hole;a*=1.-hole;
  if(uIris.w>0.){
    float w=(6.+.055*uIris.z/uPx)*uPx, e=d-rad;
    float fl=.55+.9*vn(vec2(an*4.,uT*1.4))*vn(vec2(an*17.,uT*2.2-e*.01));
    float rim=e>0.?exp(-e/w):exp(e/(w*.35));
    c+=mix(BLUE,GREEN,.5+.5*sin(an+.6))*rim*fl*1.5*uIris.w+vec3(.85,1.,.96)*exp(-abs(e)/(1.4*uPx))*uIris.w*.8;
  }
  if(uScrim.x>0.){
    float s=1.-smoothstep(uScrim.y,uScrim.z,n.y);
    if(uScrim.w>0.)s=max(s*.55,smoothstep(1.-uScrim.w,1.-uScrim.w*.35,n.x+.10*(1.-n.y))*.94);
    s*=uScrim.x; c=mix(c,vec3(0.,.008,.012),s); a=mix(a,1.,s);
    if(uAur>.01&&uScrim.w<=0.){                                     // light rising off the dark into the picture
      float y=(n.y-uScrim.y-.03*sin(n.x*4.+uT*.2))/(uScrim.z-uScrim.y);
      if(y>-.35&&y<1.5){
        float f=n.x*9.+1.8*fbm(vec2(n.x*3.,uT*.12)), ray=vn(vec2(f*4.,uT*.35)), sl=vn(vec2(n.x*2.5-uT*.07,uT*.05));
        c+=mix(GREEN,BLUE,clamp(y*1.1+.1,0.,1.))*smoothstep(-.35,.12,y)*exp(-max(y,0.)*3.2)*(.2+ray)*smoothstep(.25,.85,sl)*.34*uScrim.x*uAur;
      }
    }
  }
  if(uFront>.5&&r<1.6&&uR>1.){vec4 g=globe(q,r,px);c=c*(1.-g.a)+g.rgb;a=max(a,g.a);}
  o=vec4(min(c,vec3(1.)),clamp(a,0.,1.));
}`;
  var DOTS = `#version 300 es
in vec3 p;in vec4 s;            // place (radius 1 is the ground); size, brightness, colour 0..1 blue to green (2: white), 1 star shaped
uniform mat3 uM;uniform vec2 uC,uRes;uniform float uR,uPx;uniform vec3 uText;   // the dark ground under the text: strength, from, to
out vec3 vC;out float vK;
void main(){
  vec3 v=uM*p; float hid=v.z<0.&&length(v.xy)<1.?0.:1.; float dim=v.z<0.?.45:1.;
  gl_Position=vec4((uC+uR*v.xy)/uRes*2.-1.,0.,1.); gl_PointSize=max(1.,s.x*uPx);
  vC=(s.z>1.5?vec3(.92,1.,.98):mix(vec3(.129,.655,.784),vec3(.208,.816,.604),s.z))*s.y*hid*dim*mix(1.,.12+.88*smoothstep(uText.y,uText.z,gl_Position.y*.5+.5),uText.x); vK=s.w;
}`;
  var DOT = `#version 300 es
precision mediump float;in vec3 vC;in float vK;out vec4 o;
void main(){
  vec2 q=abs(gl_PointCoord*2.-1.); float r=length(q),f;
  if(vK>.5){ float s=pow(q.x,.5)+pow(q.y,.5); f=smoothstep(1.,.86,s)+.35*exp(-r*r*7.)*(1.-r); float b=min(1.,max(vC.g,vC.b)); o=vec4(mix(vC,vec3(b),.55*smoothstep(.95,.35,s))*f,smoothstep(1.,.86,s)*b); }
  else { f=exp(-r*r*5.)*step(r,1.); o=vec4(vC*f,0.); }
}`;

  // Light with a shape: ribbons of a set width on the screen (a trail, an orbit, a ring) and filled fans (a beam).
  var MESH = `#version 300 es
in vec3 p;in vec3 q;in vec4 s;  // place, the next place along the ribbon; side -1..1, width, brightness, colour as in the dots
uniform mat3 uM;uniform vec2 uC,uRes;uniform float uR,uPx;uniform vec3 uText;
out vec3 vC;out float vS;out vec3 vV;
void main(){
  vec3 v=uM*p,w=uM*q; vec2 a=uC+uR*v.xy,d=uC+uR*w.xy-a; float l=length(d);
  if(s.y>0.&&l>1e-4)a+=vec2(-d.y,d.x)/l*s.x*s.y*.5*uPx;
  gl_Position=vec4(a/uRes*2.-1.,0.,1.); vV=v; vS=s.y>0.?s.x:0.;
  vC=(s.w>1.5?vec3(.92,1.,.98):mix(vec3(.129,.655,.784),vec3(.208,.816,.604),s.w))*s.z*mix(1.,.12+.88*smoothstep(uText.y,uText.z,gl_Position.y*.5+.5),uText.x);
}`;
  var FILL = `#version 300 es
precision mediump float;in vec3 vC;in float vS;in vec3 vV;out vec4 o;
void main(){ float r=length(vV.xy),k=vV.z<0.?smoothstep(.995,1.005,r)*.45:1.; o=vec4(vC*k*(1.-vS*vS),0.); }`;

  function program(vs, fs) {
    var pr = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) {
      var sh = gl.createShader(x[0]); gl.shaderSource(sh, x[1]); gl.compileShader(sh); gl.attachShader(pr, sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
    });
    gl.linkProgram(pr); return pr;
  }
  var scene, dots, mesh;
  try { scene = program(QUAD, SCENE); dots = program(DOTS, DOT); mesh = program(MESH, FILL); } catch (e) { console.warn('earth: ' + e.message); return null; }
  if (!gl.getProgramParameter(scene, gl.LINK_STATUS) || !gl.getProgramParameter(dots, gl.LINK_STATUS) || !gl.getProgramParameter(mesh, gl.LINK_STATUS)) return null;
  var where = function (pr) { var c = {}; return function (n) { return n in c ? c[n] : (c[n] = gl.getUniformLocation(pr, n)); }; };
  var S = where(scene), D = where(dots), F = where(mesh);

  var quad = gl.createVertexArray(); gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var at = gl.getAttribLocation(scene, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  var cloud = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(cloud); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  [['p', 3, 0], ['s', 4, 12]].forEach(function (x) { var l = gl.getAttribLocation(dots, x[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, x[1], gl.FLOAT, false, 28, x[2]); });
  var shape = gl.createVertexArray(), buf2 = gl.createBuffer(); gl.bindVertexArray(shape); gl.bindBuffer(gl.ARRAY_BUFFER, buf2);
  [['p', 3, 0], ['q', 3, 12], ['s', 4, 24]].forEach(function (x) { var l = gl.getAttribLocation(mesh, x[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, x[1], gl.FLOAT, false, 40, x[2]); });

  var load = function (unit, url) {
    return new Promise(function (ok, no) {
      var im = new Image(); im.onerror = no;
      im.onload = function () {
        try {
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          ok();
        } catch (e) { no(e); }
      };
      im.src = url;
    });
  };
  var W = 1, H = 1, K = 1;
  return {
    ready: Promise.all([load(0, maps.day), load(1, maps.lights), load(2, maps.clouds)]),
    size: function (w, h, k) { W = w; H = h; K = k; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); },
    /** All lengths in CSS pixels from the top left; m is a row-major world-to-view matrix. */
    draw: function (s) {
      var w = canvas.width, h = canvas.height, m = [s.m[0], s.m[3], s.m[6], s.m[1], s.m[4], s.m[7], s.m[2], s.m[5], s.m[8]];
      gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
      gl.useProgram(scene); gl.bindVertexArray(quad);
      gl.uniform2f(S('uRes'), w, h); gl.uniform1f(S('uPx'), K); gl.uniform1f(S('uT'), s.t);
      gl.uniform2f(S('uC'), s.cx * K, h - s.cy * K); gl.uniform1f(S('uR'), Math.max(.5, s.r * K));
      gl.uniformMatrix3fv(S('uM'), false, m);
      gl.uniform3fv(S('uSun'), s.sun); gl.uniform3fv(S('uPin'), s.pin || [0, 1, 0]); gl.uniform1f(S('uPulse'), s.pin ? s.pulse : 0);
      gl.uniform1f(S('uSky'), s.sky); gl.uniform1f(S('uFront'), s.front ? 1 : 0); gl.uniform1f(S('uAur'), s.aurora); gl.uniform1f(S('uStars'), s.stars);
      gl.uniform2f(S('uDrift'), s.drift[0], s.drift[1]);
      gl.uniform4f(S('uIris'), s.iris[0] * K, h - s.iris[1] * K, s.iris[2] * K, s.iris[3]);
      gl.uniform4fv(S('uScrim'), s.scrim);
      gl.uniform1i(S('uDay'), 0); gl.uniform1i(S('uLights'), 1); gl.uniform1i(S('uClouds'), 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      var text = s.front || s.scrim[3] > 0 ? [0, 0, 1] : [s.scrim[0], s.scrim[1], s.scrim[2] - .06];
      if (s.mesh && s.v) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(mesh); gl.bindVertexArray(shape); gl.bindBuffer(gl.ARRAY_BUFFER, buf2);
        gl.bufferData(gl.ARRAY_BUFFER, s.mesh.subarray(0, s.v * 10), gl.DYNAMIC_DRAW);
        gl.uniformMatrix3fv(F('uM'), false, m); gl.uniform2f(F('uC'), s.cx * K, h - s.cy * K); gl.uniform2f(F('uRes'), w, h);
        gl.uniform1f(F('uR'), Math.max(.5, s.r * K)); gl.uniform1f(F('uPx'), K);
        gl.uniform3fv(F('uText'), text); gl.drawArrays(gl.TRIANGLES, 0, s.v);
      }
      if (s.dots && s.n) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(dots); gl.bindVertexArray(cloud); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, s.dots.subarray(0, s.n * 7), gl.DYNAMIC_DRAW);
        gl.uniformMatrix3fv(D('uM'), false, m); gl.uniform2f(D('uC'), s.cx * K, h - s.cy * K); gl.uniform2f(D('uRes'), w, h);
        gl.uniform1f(D('uR'), Math.max(.5, s.r * K)); gl.uniform1f(D('uPx'), K);
        gl.uniform3fv(D('uText'), text); gl.drawArrays(gl.POINTS, 0, s.n);
      }
    },
    onLost: function (fn) { canvas.addEventListener('webglcontextlost', fn); }
  };
};
