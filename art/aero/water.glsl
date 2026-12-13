// 얕은 여울의 깊이, 수면 반사, 잔물결의 글린트를 카메라 원근에 맞게 계산합니다.
float random2(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1381,.1031,.1283));
    a += dot(a, a.yzx + 31.32);
    return fract((a.x + a.y) * a.z);
}
float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(random2(i), random2(i+vec2(1.,0.)),f.x),
        mix(random2(i+vec2(0.,1.)), random2(i+vec2(1.)),f.x), f.y);
}
float surfaceHeight(vec2 p) {
    float h = 0., d = .52;
    for(int i=0;i<5;i++) {
        h += d * noise2(p);
        p = mat2(.92,-.39,.39,.92) * p * 2.12;
        d *= .48;
    }
    return h;
}
void main() {
    float y = uv.y - .61;
    if (y <= 0.) { frag = textureLod(plate, uv, 0.); return; }
    vec2 p = vec2((uv.x - .5) * 23., -26.) / (y+.174);
    vec2 e = vec2(.032,0.);
    float wave = surfaceHeight(p);
    vec2 slope = vec2(surfaceHeight(p + e) - surfaceHeight(p - e),
                      surfaceHeight(p + e.yx) - surfaceHeight(p - e.yx)) * 2.2;
    vec2 mirror = vec2(uv.x, 1.22 - uv.y);
    vec2 q = mirror + slope * (.028 + y*.82) * vec2(.31,1.2);
    q.y = min(.607, q.y);
    vec3 reflection = textureLod(plate, q, 1.1 + 1.2*y).rgb;
    float fresnel = clamp(.77 - 1.8*y + slope.y*.95,.05,.92);
    vec3 shoal = mix(vec3(.012,.472,.816), vec3(.04,.94,.885), smoothstep(.02,.37,y + .06*sin(uv.x*18.)));
    float caustics = abs(sin(wave*14.+p.x*.71) + sin(p.y*.45+wave*9.)*.42);
    shoal += vec3(.42,.28,.14) * pow(1. - smoothstep(0.,1.,caustics),6.) * smoothstep(.12,.43,y);
    vec3 color = mix(shoal, reflection * vec3(.88,1.,1.), fresnel);
    color += vec3(.15,.21,.25) * (.5 - wave);
    float sunPath = 1. - smoothstep(.01,.29, abs(q.x - .738 + slope.x*.31));
    color += vec3(1.,.98,.78) * smoothstep(.16,.37,slope.y + .11*sunPath) * (.22 + 1.59*sunPath);
    color += vec3(1.,1.,.76) * smoothstep(.22,.32, slope.y - .21 * abs(slope.x)) * .36;
    frag = vec4(color,1.);
}
