// Shaders for the treatments drawn on the graphics card (surfaces.js).
// P is a place on the page in lengths (1400 to the long side, from its centre,
// y up), N points out across the nearest edge, S is how far in from that edge.

export const SHAPE = `
  attribute vec3 edge; uniform vec4 view; uniform vec2 level; varying vec2 P, N; varying float S;
  void main(){ P = position.xy; N = edge.xy; S = edge.z; gl_Position = vec4((P - view.xy) / view.zw, level.x + level.y * S, 1.); }`;

// Whole-number maths, so every graphics chip gets the same value either side of a join.
const NOISE = `
  float h2(ivec2 p){ uvec2 q = uvec2(p) * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777215.; }
  float vn(vec2 p){ vec2 e = floor(p), f = p - e; ivec2 i = ivec2(e); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + ivec2(1, 0)), f.x), mix(h2(i + ivec2(0, 1)), h2(i + ivec2(1, 1)), f.x), f.y); }
  float speck(vec2 p){ return (vn(mat2(.8,.6,-.6,.8) * p * 1.1) * .6 + vn(mat2(.6,.8,-.8,.6) * p * .55 + 31.) * .4 - .5) * 2.; }`;

// Synthwave Chrome's face: a landscape reflected in it, with a thin bevelled frame.
export const SYNTH_FACE = `
  varying vec2 P, N; varying float S;
  uniform vec3 c[9]; uniform vec2 box; uniform float horizon, wave, ridge2, bevel, grain, seed; uniform sampler2D near;
  ${NOISE}
  float cut(float a, float x){ return clamp((x - a) / max(fwidth(x), 1e-4) + .5, 0., 1.); }
  float hills(float x){ return (vn(vec2(x / 62. + seed * 17., seed)) - .5) * 1.5 + (vn(vec2(x / 25. + seed * 31., seed + 4.)) - .5) * .6; }
  // Keeps a ridge this far from its horizon inside the shape, however wavy it is.
  float hold(float d, float h0){ float room = max(1., (d > 0. ? box.y - h0 : h0 - box.x) * .8); return room * tanh(d / room); }
  void main(){
    float tall = box.y - box.x, size = min(tall, 260.), g = speck(P) * grain;
    // the ridge rolls along the shape, and climbs where it meets the frame
    float inside = clamp((texture2D(near, P / 1400. + .5).a - .62) / .38, 0., 1.), climb = pow(1. - inside, 1.4);
    float h0 = box.x + tall * horizon, roll = wave * size * .2, h = h0 + hold(hills(P.x) * roll + climb * roll * .9, h0);
    float even = smoothstep(0., .55, abs(P.y - h0) / size), y0 = mix(h, h0, even); // follows the ridge up close, level further off
    float up = clamp((P.y - y0) / max(box.y - h0, 1.) + g * .10, 0., 1.), down = clamp((y0 - P.y) / max(h0 - box.x, 1.) + g * .10, 0., 1.);
    vec3 sky = mix(mix(c[2], c[1], smoothstep(.04, .5, up)), c[0], smoothstep(.42, 1., up));
    vec3 land = mix(mix(mix(c[3], c[4], smoothstep(.16, .44, down)), c[5], smoothstep(.36, .66, down)), c[6], smoothstep(.62, .98, down));
    if (ridge2 > 0.) { // a second, nearer hill, its top edge crisp against the dark
      float k = h0 + hold(-size * .14 - hills(P.x * .8 + 400.) * roll * .8 - climb * roll * 1.6, h0), d = clamp((k - P.y) / max(h0 - box.x, 1.) + g * .08, 0., 1.);
      vec3 hill = mix(mix(c[4], c[5], smoothstep(0., .4, d)), c[6], smoothstep(.35, .85, d));
      land = mix(land, mix(c[3], hill, cut(0., k - P.y)), ridge2);
    }
    vec3 col = mix(land, sky, cut(0., P.y - h));
    if (bevel > 0.) {
      vec2 n = normalize(N); float lit = dot(n, normalize(vec2(-.45, .9))), run = .5 + .5 * sin(dot(P, vec2(.011, .017)) + n.x * 2.);
      vec3 e = mix(c[8], c[7], smoothstep(-.75, .8, lit + (run - .5) * .5)); e = mix(e, vec3(1.), smoothstep(.72, 1., lit) * .55 * run + .1 * run); e *= 1. + g * .12;
      float a = S / bevel;
      vec3 line = mix(c[3] * .8, mix(c[2], c[7], .35), cut(1.28, a)); // dark groove, then a bright hairline
      e = mix(mix(e, e * .55, cut(0., .10 - a)), line, cut(1., a)); col = mix(e, col, cut(1.5, a));
    }
    gl_FragColor = vec4(col, 1.);
  }`;
export const SYNTH_SIDE = `
  varying vec2 P, N; varying float S; uniform vec3 c[2]; uniform float grain;
  ${NOISE}
  void main(){
    vec2 n = normalize(N); float run = .5 + .5 * sin(dot(P, vec2(.021, -.013)) + n.y * 2.);
    float t = clamp(.5 - n.y * .42 + n.x * .15 + (run - .5) * .5 - S * .25 + speck(P) * grain * .18, 0., 1.);
    gl_FragColor = vec4(mix(c[1], c[0], t), 1.);
  }`;

// 80s Chrome: a rounded surface, steep at the edge and nearly flat on top,
// with airbrushed sky and land reflected in it. round_: how far in
// the top is at most; less where the shape is narrower (near, far: see WIDTH).
export const CHROME = `
  varying vec2 P, N; varying float S; uniform vec3 tone; uniform float tint, horizon, round_; uniform sampler2D near, far, eased; uniform int drawing;
  vec3 r4(vec3 a, vec3 b, vec3 c, vec3 d, float t){ t = clamp(t, 0., 1.) * 3.; return t < 1. ? mix(a, b, t) : t < 2. ? mix(b, c, t - 1.) : mix(c, d, t - 2.); }
  vec3 r5(vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, float t){ t = clamp(t, 0., 1.) * 4.; return t < 1. ? mix(a, b, t) : t < 2. ? mix(b, c, t - 1.) : t < 3. ? mix(c, d, t - 2.) : mix(d, e, t - 3.); }
  float roll(float v){ return v <= .87 ? v : 1. - .13 * exp(-(v - .87) / .13); }
  void main(){
    const float POW = 2.4;
    vec4 a = texture2D(near, P / 1400. + .5), b = texture2D(far, P / 1400. + .5);
    float wide = max(a.r / max(a.a, .02), b.r / max(b.a, .02)), top = clamp(wide * .97, 1., round_);
    float k = clamp(1. - S / top, 0., 1.), rise = pow(max(0., 1. - pow(k, POW)), 1. / POW);
    vec2 slope = normalize(vec2(pow(k, POW - 1.), pow(rise, POW - 1.)) + vec2(0., 1e-6));
    vec3 n = vec3(N / max(length(N), 1e-6) * slope.x, slope.y);
    if (drawing == 0) { gl_FragColor = vec4(n, 1.); return; } // for the eased map: the surface blurred a little
    // Creases, where two sides meet, are eased into each other; the rest stays exact.
    vec4 e = texture2D(eased, P / 1400. + .5); vec3 m = normalize(e.xyz / max(e.a, .02) + vec3(0., 0., 1e-4));
    n = normalize(mix(n, m, smoothstep(.004, .05, 1. - dot(n, m)) * smoothstep(1., 5., S)));
    float X = n.x, Y = -n.y, v = .5 + .5 * (Y * .86 + X * .5) * 1.12 + .006 * sin(P.x / 70. - P.y / 110.);
    vec3 sky = r4(vec3(.03,.05,.28), vec3(.12,.34,.86), vec3(.55,.86,1.), vec3(1.), pow(clamp(v / horizon, 0., 1.), 1.25));
    vec3 land = r5(vec3(.10,.02,.16), vec3(.48,.08,.42), vec3(1.,.45,.35), vec3(1.,.9,.62), vec3(1.,1.,.95), pow(clamp((v - horizon) / (1. - horizon), 0., 1.), .9));
    vec3 c = mix(sky, land, clamp((v - horizon) / max(1e-4, fwidth(v) * 1.5) + .5, 0., 1.));
    float q = clamp(-Y * .75 - X * .35 + .56 * n.z, 0., 1.), sp = pow(q, 22.), core = smoothstep(.965, .995, q), l = dot(c, vec3(.299,.587,.114));
    vec3 t = mix(l * 1.12 * tone + pow(l, 4.) * .35, c, .25);
    c = mix(c, t, tint) * mix(.6, 1., smoothstep(0., .16, n.z)) + sp * .45 + core * .45;
    gl_FragColor = vec4(roll(c.r), roll(c.g), roll(c.b), 1.);
  }`;

// Hard Enamel: coloured cells between metal wires, on a badge with a metal
// border. part: 0 the badge itself, 1 a cell, 2 a wire's outer half. Its edge
// is worked out here, so artwork running past it is trimmed.
export const ENAMEL = `
  varying vec2 P, N; varying float S;
  uniform vec3 tone, metal[4], badge; uniform vec2 tilt; uniform float wire, rise, border, gloss; uniform int part;
  vec3 ramp(float t){ t = clamp(t, 0., 1.) * 3.; return t < 1. ? mix(metal[0], metal[1], t) : t < 2. ? mix(metal[1], metal[2], t - 1.) : mix(metal[2], metal[3], t - 2.); }
  const vec2 LIGHT = vec2(-.56, .83);
  // Polished metal facing n: a bright window above, a dark room below it, and light bouncing up from under.
  vec3 shine(vec2 n){
    float l = dot(n, LIGHT) + .05 * sin(dot(P, vec2(.011, .017)));
    float t = .46 + .42 * smoothstep(.02, .42, l) - .34 * smoothstep(.72, 1., l) - .42 * smoothstep(-.08, -.5, l) + .44 * smoothstep(-.62, -.95, l);
    return ramp(t + .2 * exp(-pow((l - .5) / .1, 2.)));
  }
  float band(float x, float at, float wide){ return smoothstep(wide + .006, wide - .006, abs(x - at)); }
  // Enamel: flat, but climbing the metal around it. d is how far it is from the metal.
  vec3 enamel(vec2 out_, float d, float climb){
    vec2 n = out_ * -exp(-d / max(climb, .01)) * .85; float l = dot(n, LIGHT), a = dot(P / 1400. + tilt, vec2(.5, .866));
    vec3 c = tone * (.95 + .05 * dot(P / 700., LIGHT)) * (1. + .55 * l);
    c *= 1. - .42 * exp(-d / 3.2) * clamp(dot(out_, LIGHT), 0., 1.); // the metal's shadow
    float window = band(a, .25, .075) * .27 + band(a, .115, .016) * .2;
    return mix(c, vec3(1.), clamp((window * (1. - .6 * exp(-d / 3.)) + .5 * smoothstep(.28, .62, l)) * gloss, 0., 1.));
  }
  void main(){
    vec2 q = abs(P) - (badge.xy - badge.z), turn = length(max(q, 0.)) > 0. && q.x > 0. && q.y > 0. ? normalize(q) : q.x > q.y ? vec2(1., 0.) : vec2(0., 1.);
    float e = badge.z - (length(max(q, 0.)) + min(max(q.x, q.y), 0.)), px = max(fwidth(P.x), 1e-4); vec2 away = turn * sign(P), n = N / max(length(N), 1e-6);
    vec3 col = part == 1 || part == 2 ? enamel(n, S - wire, rise) : enamel(away, max(0., e - border), 4.);
    if (part > 0) col = mix(shine(n * S / wire), col, clamp((S - wire) / px + .5, 0., 1.));
    // where the enamel meets the border
    if (part > 0 && e < border + 14.) col *= 1. - .3 * exp(-max(0., e - border) / 3.2) * clamp(dot(away, LIGHT), 0., 1.);
    col = mix(shine(away * clamp(1. - e / border * 2., -1., 1.)), col, clamp((e - border) / px + .5, 0., 1.));
    gl_FragColor = vec4(col, 1.) * clamp(e / px + .5, 0., 1.);
  }`;

export const FLAT = 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }';

export const SCREEN = 'varying vec2 at; void main(){ at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
export const BLUR = `
  varying vec2 at; uniform sampler2D from; uniform vec2 dir; uniform float sigma;
  void main(){ vec4 s = vec4(0.); float t = 0.; int n = int(ceil(sigma * 3.)); for (int i = -n; i <= n; i++) { float f = float(i), w = exp(-f * f / (2. * sigma * sigma)); s += texture2D(from, at + dir * f) * w; t += w; } gl_FragColor = s / t; }`;

// Puts a tile together: page, shadow and glow behind, the shapes, then flares.
// Rows come out top first. lit is twice the size, so each pixel averages four.
export const COMPOSE = `
  varying vec2 at; uniform sampler2D lit, haloA, haloB; uniform vec4 view; uniform vec2 gain; uniform vec4 backdrop;
  uniform vec3 page, flareColour; uniform float shadow, clear; uniform int star, count; uniform vec3 flares[20];
  ${NOISE}
  // A soft round spot: p from its middle, r its radii; brightness at four places outwards.
  float fade(float r, vec3 stops, vec4 v){ return r >= 1. ? 0. : r < stops.x ? mix(v.x, v.y, r / stops.x) : r < stops.y ? mix(v.y, v.z, (r - stops.x) / (stops.y - stops.x)) : mix(v.z, v.w, (r - stops.y) / (1. - stops.y)); }
  vec3 streak(vec2 p, vec2 size){ float r = length(p / size); return mix(vec3(1.), flareColour, clamp((r - .2) / .35, 0., 1.)) * fade(r, vec3(.2, .55, 1.), vec4(1., .7, .28, 0.)); }
  vec3 flare(vec2 p, float R){
    vec3 o;
    if (star == 1) { // 80s Chrome's
      vec2 d = abs(p) / R; float q = min(1., length(d));
      float v = q >= 1. ? 0. : (exp(-d.x * 28. - d.y * 3.5) + exp(-d.y * 28. - d.x * 3.5)) * (1. - q) + .9 * exp(-q * q * 90.) + .35 * (1. - q) * exp(-q * 7.) + .4 * exp(-abs(d.x - d.y) * 34. - q * 9.) * (1. - q);
      o = v * vec3(1.1, 1.055, 1.1);
    } else {
    float thin = max(.9, R * .018), r = length(p) / (R * .17);
    o = flareColour * fade(length(p) / (R * .85), vec3(.25, .6, 1.), vec4(.75, .3, .07, 0.)) + streak(p, vec2(R * 1.7, thin)) + streak(p, vec2(thin, R * 1.9))
      + mix(vec3(1.), flareColour, clamp((r - .45) / .55, 0., 1.)) * (r >= 1. ? 0. : r < .45 ? mix(1., .95, r / .45) : mix(.95, 0., (r - .45) / .55));
    }
    return o;
  }
  void main(){
    vec2 uv = vec2(at.x, 1. - at.y), P = view.xy + (uv * 2. - 1.) * view.zw, m = P / 1400. + .5;
    vec4 shape = texture2D(lit, uv);
    vec3 glow = texture2D(haloA, m).rgb * gain.x + texture2D(haloB, m).rgb * gain.y, shine = vec3(0.);
    float dark = shadow * texture2D(haloA, m + vec2(-5., 8.) / 1400.).a;
    for (int i = 0; i < count; i++) shine += flare(P - flares[i].xy, flares[i].z);
    vec4 o;
    if (clear > .5) {
      vec3 add = glow * (1. - shape.a) + shine; float a = shape.a + (1. - shape.a) * dark;
      a += (1. - a) * clamp(max(add.r, max(add.g, add.b)), 0., 1.);
      o = vec4(a > 0. ? clamp((shape.rgb + add) / a, 0., 1.) : vec3(0.), a);
    } else {
      vec3 back = page * (1. - dark) + backdrop.rgb * backdrop.a * clamp(1. - (length(P - vec2(0., 15.)) - 80.) / 900., 0., 1.) + glow;
      o = vec4(shape.rgb + back * (1. - shape.a) + shine, 1.);
    }
    o.rgb += (h2(ivec2(P * 97.)) - .5) / 255.; // so dark glows don't band
    gl_FragColor = o;
  }`;

// How far in from the edge each point is, up to `most`.
export const DEPTH = 'varying float S; uniform float most; void main(){ gl_FragColor = vec4(min(S, most), 0., 0., 1.); }';
// The largest circle that fits inside the shape over each point: its radius.
// Looks `reach` pixels around, and only for circles of at least `least`.
export const WIDTH = `
  varying vec2 at; uniform sampler2D from; uniform float side, least; uniform int reach;
  void main(){
    ivec2 p = ivec2(at * side); float unit = 1400. / side, best = 0.; vec4 me = texelFetch(from, p, 0);
    if (me.a < .5) { gl_FragColor = vec4(0.); return; }
    for (int y = -reach; y <= reach; y++) for (int x = -reach; x <= reach; x++) {
      ivec2 q = p + ivec2(x, y); if (q.x < 0 || q.y < 0 || q.x >= int(side) || q.y >= int(side)) continue;
      float d = texelFetch(from, q, 0).r; if (d > best && d >= least && length(vec2(x, y)) * unit <= d + unit * .5) best = d;
    }
    gl_FragColor = vec4(best > 0. ? best + unit * .25 : 0., 0., 0., 1.);
  }`;
