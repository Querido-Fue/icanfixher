// 정수 파수의 평면파를 중첩하고 미분합니다. 테두리를 매끄럽게 반복할 수 있는 접선 공간 노말입니다.
void main() {
    vec2 slope = vec2(0.);
    for(int i=0; i<48; i++) {
        float k = float(i);
        float freq = 2.8 + k * .46;
        vec2 direction = round(vec2(cos(k * 2.29), sin(k * 2.29)) * freq);
        float phase = 6.2831853 * dot(uv, direction) + k * 1.74;
        slope += direction * cos(phase) * (.127 / freq) * (1. - k * .014);
    }
    frag = vec4(normalize(vec3(slope.x, -slope.y, 1.)) * .5 + .5, 1.);
}
