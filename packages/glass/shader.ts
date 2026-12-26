// Full-screen triangle in a lens-sized framebuffer. CSS and texture coordinates
// both start at top left. All input colors are opaque sRGB.
export const vertex = `#version 300 es
layout(location=0) in vec2 p;
out vec2 uv;
void main() {
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(2.0 * p - 1.0, 0., 1.);
}`

export const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source;
uniform vec4 region;
uniform vec2 size;
uniform vec3 accent;
uniform vec3 checked;
uniform vec3 neutral;
uniform vec3 surface;
uniform vec4 control; // mode (image, track, switch), lift, direction, fill
uniform vec2 tipOffset; // fill endpoint and overtravel thickness
uniform vec2 extent;  // physical rail ends relative to thumb center, CSS px
uniform float light;
uniform float focus;

// The switch projects a known, committed rail. The inner rail and
// reflected light are dispersed independently at the curved boundary.
vec3 switchSample(vec2 p, vec2 n, float depth) {
  float offset = -.5 * (extent.x + extent.y);
  float edge = 1. - smoothstep(0.,7.4,depth);
  float side = smoothstep(8.,22.,abs(p.x));
  float reach = side * focus * smoothstep(0.,6.,6.3 - offset * clamp(p.x/14.,-1.,1.));
  vec2 q = p + vec2(offset,0.) - n * edge * reach * vec2(3.9,4.8);
  float span = 18.2 - 1.18 * (1. - smoothstep(0.,10.,abs(offset)));
  float sd = 10.54 - 4.95 * (1. - focus) - length(vec2(max(0.,abs(q.x)-span),q.y));
  float blur = .72 + 19. * (1.-focus) + 3.4*reach + 2.3*edge;
  vec3 delta = vec3(1.,0.,-1.) * (edge + reach*.58) * focus * .54 * clamp(p.x*p.y/160.,-1.,1.);
  vec3 through = smoothstep(vec3(0.),vec3(1.),.5 + (sd + delta) / blur);
  float fill = control.w;
  vec3 rail = mix(neutral,checked,fill);
  float haze = .029*fill + .17*(1.-focus);
  vec3 ink = rail*(.992-haze) + surface*haze;
  float shade = .036 + (1.-smoothstep(0.,11.,depth))*max(0.,-n.y)*.12;
  vec3 rgb = mix(surface*(1.-shade*focus),ink,through);
  // As in the CPU projection, all three rim bands are exactly zero
  // inside this depth, including their full chromatic displacement.
  if (depth >= 3.5) return rgb;
  float xy = n.x*n.y;
  float incidence = -.85*n.y + .42*n.x - 3.5*max(n.x,0.)*max(-n.y,0.);
  float bounce = -abs(n.y) + .36*n.x + 2.8*min(0.,xy)*sign(n.x);
  vec3 d = depth - vec3(-.119,.09,.119) * incidence;
  vec3 line = 1. - smoothstep(vec3(.24),vec3(1.19),d);
  float illumination = smoothstep(0.,1.,.32 - .88*n.x - 1.2*n.y);
  vec3 path = depth-1.21 + vec3(-.34,0.,.34)*bounce;
  vec3 secondary = .15*(1.-smoothstep(vec3(0.),vec3(1.08),abs(path)));
  vec3 spec = (illumination*.99*line + secondary)*focus;
  vec3 reflected = surface.r > .5 ? mix(surface*.024,rail*.68,fill) : mix(vec3(.255),rail*.88,fill);
  float phase = (.56*n.x - .42*abs(n.y)) * (1.-2.*abs(xy)) - 1.65*xy;
  vec3 radii = abs(depth-.72 - vec3(-1.,0.,1.)*phase);
  float wash = .67 - .22*n.x + .22*abs(xy);
  float ambient = surface.r > .5 ? 0. : .369*(1.-fill);
  vec3 halo = (1.-smoothstep(vec3(0.),vec3(1.34),radii))*wash*focus*(.055+.74*fill+1.071*ambient);
  return rgb + (reflected-rgb)*spec + (ink+ambient-rgb)*halo;
}

vec3 sampleSource(vec2 p) {
  if (control.x < 0.5) {
    return texture(source, clamp(region.xy + p * region.zw, vec2(.001), vec2(.999))).rgb;
  }
  vec2 point = (p - .5) * size;
  float track = 3.0 * tipOffset.y;
  float x = clamp(point.x, extent.x+track, extent.y-track);
  float feather = .46 + (1.-focus)*4.1;
  float mask = 1.0-smoothstep(track-feather,track+feather,length(vec2(point.x-x,point.y)));
  float r = min(track, control.w*.5);
  float tip = length(vec2(max(0.,abs(point.x*control.z-tipOffset.x+control.w*.5)-control.w*.5+r),point.y));
  float fill = (1.-smoothstep(r-feather,r+feather,tip))*min(1.,control.w);
  return mix(surface,mix(neutral,accent,fill),mask);
}

void main() {
  float r = size.y * .5;
  vec2 p = (uv - .5) * size;
  float halfBar = max(0., size.x * .5 - r);
  vec2 edge = p - vec2(clamp(p.x,-halfBar,halfBar),0.);
  float d = length(edge);
  vec2 normal = edge / max(.001,d);
  if (control.x > 1.5) {
    color = vec4(switchSample(p,normal,max(0.,r-d)),1.);
    return;
  }
  float rho = clamp(d/r,0.,1.);
  float bevel = smoothstep(control.x < .5 ? .81 : .70,1.,rho);
  float strength = control.x < .5 ? mix(.32,1.,control.y) : control.y;
  // Unit incident vector through a rounded, flattened cap. Refract the ray
  // once then intersect a plane behind the cap. Center magnification is mild.
  vec3 n = normalize(vec3(normal * (bevel * 2.65 + rho * .12),1.));
  vec3 ray = refract(vec3(0.,0.,-1.),n,1./1.47);
  float thickness = r * (control.x < .5 ? .56 : .62) * strength;
  vec2 bend = ray.xy * thickness / max(.28, -ray.z);
  vec2 center = uv + (bend - (control.x < .5 ? .012 : .015) * p * strength) / size;
  vec2 spread = normal * smoothstep(.71,.98,rho) * strength * min(r*.068,1.05) / size;
  vec3 rgb = vec3(sampleSource(center-spread).r, sampleSource(center).g, sampleSource(center+spread).b);
  if (control.x > .5) {
    float d0 = max(0.,r-d);
    float shadow = smoothstep(.22,.98,-normal.y) * smoothstep(0.,1.,1.-d0/10.) * .095;
    vec3 line = (1.-smoothstep(vec3(.05),vec3(.84),d0+vec3(.18,.045,-.18)*normal.x));
    vec3 rim = mix(vec3(.25,.29,.35),vec3(.94,1.,1.),smoothstep(-1.,.5,normal.y));
    color = vec4(mix(rgb*(1.-shadow),rim,line*.48*focus),1.);
    return;
  }
  vec3 key = normalize(vec3(light,-.7,.72));
  float spec = pow(max(0.,dot(reflect(vec3(0.,0.,-1.),n),key)),20.);
  float fresnel = .036 + .964 * pow(1.-n.z,5.);
  float shine = bevel * (.055 + spec*.72) + fresnel;
  vec3 environment = vec3(.9,.97,1.);
  if (control.x < .5) {
    // Return a compressed reversed image of the actual glyphs on the inner rim.
    float rim = smoothstep(.79,.89,rho) * (1.-smoothstep(.96,1.,rho));
    vec2 bounce = .5 + normal * (.45 - 2.8 * (rho-.815));
    rgb = mix(rgb, sampleSource(bounce), .14 * rim * control.y);
    vec2 mirrored = vec2(uv.x, (1.055-uv.y)/.29);
    float echo = smoothstep(.68,.85,uv.y) * rim;
    rgb = mix(rgb, sampleSource(mirrored), .30 * echo * control.y);
    environment = mix(environment,sampleSource(.5 - .48*normal),.4);
  }
  color = vec4(mix(rgb,environment,min(shine,.5)*strength*.62),1.);
}`
