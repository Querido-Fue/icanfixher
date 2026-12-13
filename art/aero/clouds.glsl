// 수평선 너머 적운을 여러 깊이에서 적분합니다. 하늘과 흰 구름의 반사는 water.glsl이 공유합니다.
float hash3(vec3 p) {
    p = fract(p * vec3(0.1093, 0.11369, 0.13787));
    p += dot(p, p.yzx + 31.23);
    return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec3 a = vec3(1.,0.,0.);
    return mix(
        mix(mix(hash3(i), hash3(i + a), f.x), mix(hash3(i + a.yxz), hash3(i + a.xxy), f.x), f.y),
        mix(mix(hash3(i + a.yzx), hash3(i + a.xyx), f.x), mix(hash3(i + a.yxx), hash3(i + 1.), f.x), f.y), f.z);
}

float fbm(vec3 p) {
    mat3 m = mat3(.80, .0, .60, -.36, .80, .48, -.48, -.60, .64);
    float a = .51, f = 0.;
    for(int i = 0; i < 7; i++) {
        f += a * noise3(p);
        p = m * p * 2.07 + vec3(13.71, 20.18, 4.89);
        a *= .5;
    }
    return f;
}

const float aspect = 16. / 9.;
const vec2 sun = vec2(.738,.125);
const vec3 light = vec3(.67, -.7, -.25);
float profile(vec3 p) {
    float left = length((p - vec3(.054,.401,.41)) * vec3(4.25, 6.5, 3.3));
    float top = length((p - vec3(.137,.322,.43)) * vec3(9., 7., 4.1));
    float right = length((p - vec3(.964,.393,.56)) * vec3(4.9, 6., 3.));
    float spire = length((p - vec3(1.036,.237,.60)) * vec3(9., 6.5, 3.9));
    float lower = length((p - vec3(.21,.46,.36)) * vec3(6.9, 10., 2.8));
    float bank = length((p - vec3(.52,.56,.76)) * vec3(1.9, 13.5, 5.3));
    float mid = length((p - vec3(.605,.492,.78)) * vec3(12., 15., 7.9));
    return min(min(min(left, top), min(right, spire)), min(lower, min(bank, mid)));
}

float fog(vec3 p) {
    float d = profile(p);
    if (d > 1.96) return 0.;
    float moisture = fbm(p * vec3(21., 12., 9.) + vec3(3., 1., 23.));
    return smoothstep(-.1, .22, .77 - d + (moisture - .44) * 2.75)
        * (1. - smoothstep(.525, .623, p.y)) * (1. - smoothstep(1.27, 1.96, d));
}

void main() {
    vec2 p = uv;
    vec2 ray = (p - sun) * vec2(aspect, 1.);
    float r = length(ray);
    float haze = clamp(p.y * 1.63, 0., 1.);
    vec3 sky = mix(vec3(.012, .322, .812), vec3(.043,.762,1.01), smoothstep(-.04, .49, p.y));
    sky = mix(sky, vec3(.88,1.,1.), pow(haze, 3.6));
    float cirrus = fbm(vec3(p.x * 4.5, p.y * 16. + sin(4. + p.x * 3.) * 4., 41.56));
    sky = mix(sky, vec3(.92,1.,1.), smoothstep(.47,.79,cirrus) * .32);
    sky += vec3(.4,.35,.15) * exp(-r*2.6);
    float jitter = hash3(vec3(gl_FragCoord.xy,5.7));
    vec4 cloud = vec4(0.);
    for(int i=0; i<104; i++) {
        if(cloud.a > .998) break;
        vec3 q = vec3(p, (float(i) + jitter) / 104.);
        float v = fog(q);
        if (v <= .001) continue;
        float occlusion = 0.;
        for(int j=0; j<6; j++) {
            float t = .008 * pow(1.9, float(j));
            occlusion += fog(q + light*t) * (.64 + .12 * float(j));
        }
        float bounce = clamp(.27 + (q.y - .33) * 1.44 + q.z * .25, .0, 1.);
        vec3 shade = mix(vec3(.378,.614,.914),vec3(.826,.958,1.), bounce);
        vec3 radiance = mix(shade, vec3(1.13,1.13,1.09), exp(-.68*occlusion));
        radiance += vec3(.095,.075,.01) * exp(-r * 3.4);
        float alpha = 1. - exp(-.36 * v);
        cloud += (1. - cloud.a) * vec4(radiance * alpha, alpha);
    }
    vec3 color = sky * (1. - cloud.a) + cloud.rgb;
    float angle = atan(ray.y, ray.x);
    float beams = noise3(vec3(vec2(cos(angle),sin(angle))*22.,44.)) + .43*noise3(vec3(vec2(cos(angle),sin(angle))*100., 18.));
    color += vec3(1., .94, .67) * (.155 * beams * exp(-r*4.5) + .83 * exp(-r*17.) + .93*exp(-r*62.));
    color += vec3(.86,.94,1.) * (.27*exp(-abs(ray.y)*190. - r*8.) + .12*exp(-abs(ray.x)*90.-r*10.));
    color += (jitter - .5) / 255.;
    frag = vec4(color, 1.);
}
