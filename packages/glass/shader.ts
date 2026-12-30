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
uniform sampler2D paperImage;
uniform vec4 paperRegion;
uniform vec4 region;
uniform vec2 size;
uniform vec3 accent;
uniform vec3 checked;
uniform vec3 neutral;
uniform vec3 surface;
uniform vec4 control; // mode (image, track, switch, selection), lift, direction, fill
uniform vec2 tipOffset; // fill endpoint and overtravel thickness
uniform vec2 extent;  // physical rail ends relative to thumb center, CSS px
uniform float light;
uniform float daylight; // Suppress added light, never the registered scene.
uniform float focus;
uniform vec3 strain; // xx, xy, yy of the screen-space strain
uniform vec2 contact;
uniform float diffusion;

// The background is anchored at the physical left edge, not at the
// moving lens centre. Only the registered material enters this sampler.
vec3 substrate(vec2 point) {
  if (paperRegion.z == 0.) return surface;
  vec2 st = paperRegion.xy + (point-vec2(extent.x,0.))*paperRegion.zw;
  return textureLod(paperImage,st,0.).rgb;
}

// The switch projects a known, committed rail. The inner rail and
// reflected light are dispersed independently at the curved boundary.
vec3 switchSample(vec2 p, vec2 n, float depth) {
  float offset = -.5 * (extent.x + extent.y);
  float u = max(0.,1.-depth/7.4);
  float edge = u*u;
  float slope = .72*edge / sqrt(1.-.91*edge);
  float side = smoothstep(8.,22.,abs(p.x));
  float reach = side * focus * smoothstep(0.,6.,6.3 - offset * clamp(p.x/14.,-1.,1.));
  vec3 ray = refract(vec3(0.,0.,-1.),normalize(vec3(n*slope,1.)),1./1.49);
  vec2 q = p + vec2(offset,0.) + ray.xy * (7.8 * reach / -ray.z);
  float span = 18.2 - 1.18 * (1. - smoothstep(0.,10.,abs(offset)));
  float sd = 10.54 - 4.95 * (1. - focus) - length(vec2(max(0.,abs(q.x)-span),q.y));
  float blur = .72 + 19. * (1.-focus) + 3.4*reach + 2.3*edge;
  vec3 delta = vec3(1.,0.,-1.) * (edge + reach*.58) * focus * .54 * clamp(p.x*p.y/160.,-1.,1.);
  vec3 through = smoothstep(vec3(0.),vec3(1.),.5 + (sd + delta) / blur);
  float fill = control.w;
  vec3 rail = mix(neutral,checked,fill);
  float haze = .029*fill + .17*(1.-focus);
  vec3 base = substrate(q - vec2(offset,0.));
  vec3 ink = rail*(.992-haze) + base*haze;
  float shade = (1.-smoothstep(0.,9.,depth))*(.036 + max(0.,-n.y)*.12);
  vec3 rgb = mix(base*(1.-shade*focus),ink,through);
  float facing = n.x*light - n.y*(.86 - .2*contact.y);
  float glint = edge * smoothstep(-.34,.66,facing) * focus;
  float back = edge*edge * smoothstep(0.,1.,-facing) * focus;
  vec2 outside = p + vec2(offset,0.) + n * 5.;
  float onRail = (1.-smoothstep(19.,27.,abs(outside.x))) * (1.-smoothstep(11.,15.,abs(outside.y)));
  // Resolve the reflected bands along the local normal after sampling
  // the rounded shoulder. The shift reverses across the light axis.
  float shift = dot(n,vec2(.38,-.31));
  vec3 spec = smoothstep(vec3(0.),vec3(1.08),1.34-depth+vec3(-shift,0.,shift))*glint;
  float ambient = max(0.,.46-dot(surface,vec3(.25,.5,.25)))*(1.-fill);
  vec3 reflected = surface*(.1+ambient) + rail*(.57*fill);
  // The outer shoulder of a switch also sees the registered artwork.
  // Keep the state-bearing rail opaque where it covers that artwork.
  vec3 returning = vec3(1.);
  if (paperRegion.z > 0.) {
    vec3 sky = substrate(p + n*(5.+6.*edge));
    reflected = mix(reflected,sky,.74*edge);
    returning = mix(returning,sky,.68);
  }
  vec3 c = mix(rgb,mix(reflected,ink,onRail),spec);
  return c + (returning-c)*back*mix(.26,.69,daylight) + (ink+ambient-c)*edge*edge*.24*focus;
}

vec3 sampleSource(vec2 p) {
  vec2 point = (p - .5) * size;
  float track = 3.0 * tipOffset.y;
  float x = clamp(point.x, extent.x+track, extent.y-track);
  float feather = .46 + (1.-focus)*4.1;
  float mask = 1.0-smoothstep(track-feather,track+feather,length(vec2(point.x-x,point.y)));
  float r = min(track, control.w*.5);
  float tip = length(vec2(max(0.,abs(point.x*control.z-tipOffset.x+control.w*.5)-control.w*.5+r),point.y));
  float fill = (1.-smoothstep(r-feather,r+feather,tip))*min(1.,control.w);
  return mix(substrate(point),mix(neutral,accent,fill),mask);
}

// Top-left coordinates and CSS pixels throughout. Map into the approved
// texture only at the last step. sRGB textures decode BEFORE interpolation.
vec2 texel(vec2 p) { return region.xy + (.5 + p / size)*region.zw; }

vec3 encode(vec3 linear) {
  vec3 c = clamp(linear,0.,1.);
  return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
}

// Average the light over a footprint on the source plane, never over the
// composited lens. The steepest part of the roll-off compresses lettering.
vec3 transmission(vec2 green, vec2 red, vec2 blue, float rho, float lift) {
  float blur = smoothstep(.91,1.,rho)*.73;
  vec2 mid = texel(green);
  vec3 clear = vec3(textureLod(source,texel(red),blur).r,
                    textureLod(source,mid,blur).g,
                    textureLod(source,texel(blue),blur).b);
  if (diffusion < .001) return clear;
  // Four interleaved bilinear taps on a prefiltered level. Restore some
  // definition near the bevel and retain local colour in the diffused core.
  float level = 4.86 - 1.9*smoothstep(.72,1.,rho) - .4*lift;
  vec2 t = exp2(level)/vec2(textureSize(source,0));
  vec2 a = vec2(.51,.21)*t, b = vec2(-.21,.51)*t;
  vec3 fog = .25*(textureLod(source,mid+a,level).rgb + textureLod(source,mid-a,level).rgb +
                  textureLod(source,mid+b,level).rgb + textureLod(source,mid-b,level).rgb);
  // A uniform source must keep its colour at every diffusion level.
  return mix(clear,fog,diffusion);
}

const vec3 incident = vec3(0.,0.,-1.);
vec2 trace(vec3 normal, float height, float eta) {
  vec3 t = refract(incident,normal,eta);
  return t.xy * (height / -t.z);
}

float fresnel(float cosI) {
  float n = 1.49;
  float cosT = sqrt(1. - (1. - cosI*cosI)/(n*n));
  float s = (cosI - n*cosT)/(cosI + n*cosT);
  float p = (n*cosI - cosT)/(n*cosI + cosT);
  return .5*(s*s + p*p);
}

// Only downward reflections hit the backing plane. Reject tangents and
// fade the last mip footprint at the edge instead of streaking a texel.
vec3 environment(vec2 p, vec3 R, float height, vec2 key) {
  float facing = dot(R.xy,key);
  vec3 sky = vec3(.045,.053,.068) + daylight*vec3(.50,.54,.59)*pow(abs(facing),6.);
  if (R.z >= -.15) return sky;
  vec2 hit = texel(p + R.xy * (height/-R.z));
  vec2 room = min(hit,1.-hit)*vec2(textureSize(source,0));
  float visible = smoothstep(0.,14.,min(room.x,room.y))*smoothstep(.15,.60,-R.z);
  float lod = 3.75 - 1.85*smoothstep(.5,.96,-R.z);
  return mix(sky,textureLod(source,hit,lod).rgb,visible);
}

vec3 lens(vec2 local, vec2 axis, float rho, float radius) {
  float lift = control.y;
  mat2 A = mat2(strain.x,strain.y,strain.y,strain.z);
  vec2 p = A*local;
  // The screen-space gradient is the inverse transpose of the CSS stretch.
  vec2 g = transpose(inverse(A))*axis;
  float u = max(0.,(rho-.8)*5.);
  float z = sqrt(1.-.91*u*u);
  // capRay in core/optics.ts gives the corresponding SVG construction.
  float t = max(0.,1.-(1.-z)/.028);
  float slope = .09*rho + 1.60*u/z*(1.-t*t);
  float sag = (1.-z)-(.028/3.)*(1.-t*t*t);
  float h = radius*(.74+.11*lift-.045*rho*rho-(.32/.91)*sag);
  vec3 N = normalize(vec3(g*slope,1.));
  vec2 green = p + trace(N,h,1./1.49);
  // Red has the lower refractive index. Bound dispersion in screen pixels.
  float delta = (.003 + .008*lift)*min(1.,108./radius);
  vec2 red = p + trace(N,h,1./(1.49-delta));
  vec2 blue = p + trace(N,h,1./(1.49+delta));
  vec3 through = transmission(green,red,blue,rho,lift);
  vec2 key = normalize(vec2(light,-.86-.35*lift*contact.y));
  vec3 R = reflect(incident,N);
  vec3 reflectance = environment(p,R,h,key);
  float facing = dot(normalize(g+vec2(.00001)),key);
  // The simulated sky belongs to the curved shoulder. A flat face has
  // no registered environment above it, so preserve the transmitted light.
  float shoulder = smoothstep(0.,.18,u);
  float f = fresnel(N.z)*shoulder;
  float depth = max(0.,(1.-rho)*radius);
  float shade = .19*smoothstep(.04,.65,u)*(.44+.56*max(0.,-axis.y));
  vec3 c = mix(through*(1.-shade),reflectance,f);
  float sparkle = pow(max(0.,dot(R,normalize(vec3(key,.64)))),28.);
  float back = pow(max(0.,dot(R,normalize(vec3(-key,.33)))),16.);
  // Diffuse key, secondary strip, then a subpixel lip. Two arcs, never
  // a painted ring. Limit incident light on already-white glyphs.
  float lip = 1.-smoothstep(.18,1.84,depth);
  float stripe = .72*pow(max(facing,0.),4.) + .51*pow(max(-facing,0.),6.);
  float glint = sparkle*.12 + back*.065 + stripe*(lip + .25*u*u*u*u);
  // Night keeps only the subpixel lip. The letter plane and the exterior
  // reflection in reflectance have already been sampled at full exposure.
  glint = mix(.18*stripe*lip,glint,daylight);
  c += (.91+.09*lift)*glint*(1.-c)*shoulder;
  return encode(c);
}

// Top and bottom of the trough are distinct from the outer lens.
// Refract the registered swatch and that rounded trough as a single plane.
float trough(vec2 q) {
  float radius = 2.+.5*size.y/strain.z;
  float x = clamp(q.x,extent.x+radius,extent.y-radius);
  return radius - length(q-vec2(x,0.));
}

vec3 underSelector(vec2 q, vec2 image) {
  vec3 paper = substrate(image);
  float depth = trough(q);
  // Mirror the CSS track's contrast(.77) in the same sRGB space. The
  // inner seam is a narrow source for refraction, not a tint on the lens.
  float coverage = smoothstep(-.45,.45,depth);
  float rim = 1.-smoothstep(.05,1.28,abs(depth-.38));
  vec3 rail = mix(paper,vec3(.5),.23*coverage);
  return mix(rail,vec3(1.),(.47+.05*daylight)*rim);
}

vec3 selectorGlass(vec2 p, vec2 n, float d, float r) {
  float u = 1.-clamp(d / (.53*r),0.,1.);
  float slope = 1.26*u*u / sqrt(1.-.92*u*u);
  vec3 N = normalize(vec3(n*slope,1.));
  // Thin out at the tangent. A constant thickness overshoots the track
  // seam completely, leaving a flat centre and an artificial white outline.
  float lift = clamp(control.y,0.,1.);
  float h = r * (.61-.44*u*u)*lift;
  vec2 t = trace(N,h,1./1.49);
  // The seam is straight but its image turns up the capsule. Only the
  // normal component across the trough shortens its apparent height.
  vec2 q = p+t*mix(.06,1.,smoothstep(.81,1.,abs(n.y)));
  // The curved shoulders magnify the separation of the reflected seam.
  // Artwork follows the original rays, without that magnification.
  float path = 1.+(1.5+17.*abs(n.x*n.y))*dot(N.xy,N.xy);
  vec2 red = trace(N,h,1./1.469);
  vec2 blue = trace(N,h,1./1.516);
  vec3 pass = vec3(underSelector(q+path*(red-t),p+red).r,underSelector(q,p+t).g,
                   underSelector(q+path*(blue-t),p+blue).b);
  vec3 R = reflect(incident,N);
  vec2 hit = p + R.xy * h/max(.29,-R.z);
  float f = fresnel(N.z)*smoothstep(.28,.72,-R.z);
  vec3 c = mix(pass,underSelector(hit,hit),f);
  vec2 key = normalize(vec2(light,-.85+.23*contact.y));
  float side = dot(key,n);
  float lip = 1.-smoothstep(.18,1.36,d);
  float rim = pow(max(0.,side),3.) + .8*pow(max(0.,-side),4.);
  float along = p.x / (.5*size.x);
  float ray = along + (n.y > 0. ? light : -light)*.54;
  float strip = exp(-4.3*ray*ray)*abs(n.y);
  float shade = smoothstep(.14,.9,u)*(.14+.25*max(0.,-n.y));
  // The grazing reflection darkens the silhouette in low ambient light.
  // The narrow return from the bevel is strongest at opposite shoulders.
  c *= 1.-shade*(1.-.71*daylight)-.34*(1.-daylight)*lip;
  float glint = (.036*rim+.055*strip)*u + daylight*lip*(.21+.4*rim);
  return mix(c,vec3(1.),glint);
}

void main() {
  float r = size.y * .5;
  vec2 p = (uv - .5) * size;
  // CSS cuts a round cap before stretching the thumb. Transform back
  // into that circle and apply the inverse transpose to its normal.
  float ax = (control.x == 1. || control.x == 3.) ? strain.z / strain.x : 1.;
  vec2 local = vec2(p.x*ax,p.y);
  float halfBar = max(0., size.x * .5 * ax - r);
  vec2 edge = local - vec2(clamp(local.x,-halfBar,halfBar),0.);
  float d = length(edge);
  vec2 gradient = vec2(edge.x*ax,edge.y);
  vec2 normal = gradient/max(.001,length(gradient));
  float rho = clamp(d/r,0.,1.);
  if (control.x < .5) {
    color = vec4(lens(p,normal,rho,r),1.);
    return;
  }
  float depth = max(0.,r-d);
  if (control.x > 2.5) {
    color = vec4(selectorGlass(p,normal,depth,r),1.);
    return;
  }
  if (control.x > 1.5) {
    color = vec4(switchSample(p,normal,depth),1.);
    return;
  }
  // The raised rail broadens at its curved ends. The cross section is
  // flat in the centre and joins a cubic shoulder with zero initial slope.
  float u = max(0.,1.-depth/(.44*r));
  float z = sqrt(1.-.95*u*u*u);
  float h = control.y*(r*(1.-.3582*(1.-z))+8.5);
  vec3 N = normalize(vec3(normal*(1.16*u*u/z),1.));
  vec2 t = trace(N,h,1./1.49);
  // An elongated side cap has a different transverse focal length.
  // Compensate only on its shoulder, leaving the flat track unchanged.
  float side = normal.x*normal.x;
  t.y *= mix(1.,ax * (1.59/1.54),.92*side);
  vec2 center = uv + t/size;
  // Bound the wavelength separation to a fraction of a CSS pixel even
  // when the thumb stretches on a fast reversal.
  vec2 spread = t*min(.025,.28/max(.001,length(t)))/size;
  vec3 through = vec3(sampleSource(center-spread).r, sampleSource(center).g, sampleSource(center+spread).b);
  // Integrate the footprint of the steepest rays over the backing rail.
  vec2 footprint = vec2(0.,1.2*u*u*side) / size;
  through = .6*through + .2*(sampleSource(center-footprint)+sampleSource(center+footprint));
  vec3 R = reflect(incident,N);
  vec3 beyond = sampleSource(uv + R.xy * (h/max(.21,-R.z)) / size);
  float f = smoothstep(.2,.64,-R.z)*fresnel(N.z);
  vec3 c = mix(through,beyond,f);
  // A second, compressed traversal of the actual fill only reaches the
  // narrow lip. It moves with the fill end, including in a paired range.
  vec2 key = normalize(vec2(light,-.86+.22*contact.y));
  float facing = dot(normal,key);
  float shadow = smoothstep(.12,.94,-normal.y)*smoothstep(0.,1.,1.-depth/12.);
  c *= 1.-.112*shadow;
  float lip = 1.-smoothstep(.24,1.4,depth);
  float hot = pow(max(0.,dot(R,normalize(vec3(key,.63)))),14.);
  float rim = .24 + .76*pow(max(0.,-facing),4.);
  float edgeLight = pow(max(0.,facing),4.) * lip;
  float shine = mix((.16+.22*rim)*lip, hot*.27 + rim*lip*.69 + edgeLight*.51,daylight);
  float span = (p.x/r-.7*light);
  float arc = exp(-2.8*span*span)*abs(normal.y);
  vec2 inner = p + (1.12+.006*r)*t - vec2(.26*r*control.z,0.);
  // Near the horizon a finite pixel sees the compressed return of the
  // coloured rail. Integrate towards the centre of the reflected strip.
  inner.y *= 1.-.78*lip;
  vec3 returned = sampleSource(.5 + inner/size);
  float ribbon = arc*lip*focus;
  c = mix(c,returned,ribbon*(normal.y < 0. ? .94 : .45));
  c = mix(c,vec3(1.),shine*focus*(1.-.76*ribbon));
  color = vec4(c,1.);
}`
