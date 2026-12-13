/**
 * 여름 만의 수면, 비눗막, 포인터 파동 셰이더입니다.
 * RGBA8에 높이와 속도를 각각 양·음 두 채널로 나눠 저장합니다.
 * 제곱근 부호화로 작은 파문의 정밀도를 유지하고 영점은 투명한 검정으로 둡니다.
 */
const wave = `
    float unpackPair(vec2 p) { return p.x*p.x - p.y*p.y; }
    vec4 waveState(float h, float speed) {
        return sqrt(clamp(vec4(h, -h, speed, -speed), 0.0, 1.0));
    }
`;

export const PROGRAM_UNIFORMS = Object.freeze({
    copy: ['u_texture'],
    apply: ['u_state', 'u_previous', 'u_position', 'u_radius', 'u_tap', 'u_drag'],
    simulate: ['u_state', 'u_depth', 'u_texel', 'u_step', 'u_speed', 'u_damping'],
    water: ['u_base', 'u_shore', 'u_swell', 'u_time', 'u_current', 'u_amplitude'],
    combine: ['u_state', 'u_water', 'u_texel', 'u_strength', 'u_time', 'u_pointer', 'u_burst', 'u_pixel']
});

export const FRAGMENT_BODIES = Object.freeze({
    copy: `
        uniform sampler2D u_texture;
        void main() { FRAG_COLOR = SAMPLE_2D(u_texture, v_uv); }
    `,
    apply: wave + `
        uniform sampler2D u_state;
        uniform vec2 u_position, u_previous;
        uniform float u_radius, u_tap, u_drag;
        void main() {
            vec4 field = SAMPLE_2D(u_state, v_uv);
            vec2 ratio = vec2(1.777778, 1.);
            vec2 motion = (u_position - u_previous) * ratio;
            vec2 offset = (v_uv - u_previous) * ratio;
            float before = dot(motion, motion);
            // 점으로 찍지 않고 마지막 두 표본 사이의 선분을 따라 누릅니다.
            float tip = clamp(dot(offset, motion) / max(before, .0000001), 0., 1.);
            vec2 d = (offset - motion * tip) / u_radius;
            vec2 click = (offset - motion) / (u_radius * 1.75);
            float displacement = exp(-dot(d,d) * 1.8) * min(1., 92.*sqrt(before)) * (.112 + .11*u_drag);
            displacement += exp(-dot(click,click)*1.5)*u_tap*.8;
            FRAG_COLOR = waveState(unpackPair(field.rg) - displacement, unpackPair(field.ba) + .02*displacement);
        }
    `,
    simulate: wave + `
        uniform sampler2D u_state, u_depth;
        uniform vec2 u_texel;
        uniform float u_step, u_speed, u_damping;
        float heightAt(vec2 st) { return unpackPair(SAMPLE_2D(u_state, st).rg); }
        void main() {
            vec4 state = SAMPLE_2D(u_state, v_uv);
            vec3 depth = SAMPLE_2D(u_depth, v_uv).rgb;
            float h = unpackPair(state.rg);
            float laplace = heightAt(v_uv + vec2(u_texel.x, 0.)) + heightAt(v_uv - vec2(u_texel.x, 0.))
                + heightAt(v_uv + vec2(0.,u_texel.y)) + heightAt(v_uv - vec2(0.,u_texel.y)) - 4.*h;
            vec2 edge = min(v_uv, 1. - v_uv);
            float damp = u_damping - .042 * (1.-depth.g) - .26*(1.-smoothstep(.0,.035,min(edge.x,edge.y)));
            float k = min(.36, u_speed * (.7 + .3*depth.r));
            float v = (unpackPair(state.ba) + (k * laplace - .013*h) * u_step) * pow(damp, u_step);
            float next = (h + v * u_step) * (1. - .018 * u_step);
            FRAG_COLOR = waveState(next, v);
        }
    `,
    water: `
        uniform sampler2D u_base, u_shore, u_swell;
        uniform float u_time, u_amplitude;
        uniform vec2 u_current;
        void main() {
            vec3 wet = SAMPLE_2D(u_shore, v_uv).rgb;
            vec2 p = v_uv;
            vec3 glint = vec3(0.);
            if (wet.r > .001) {
                // 원근을 반영한 수면 좌표. 먼 수면에는 짧고 얇은 파도, 전경에는 긴 여울을 둡니다.
                float z = 1./(.265 + .39 - v_uv.y);
                vec2 uv = vec2((p.x-.5)*1.42, 1.42)*z;
                vec2 drift = u_time*u_current;
                vec2 a = SAMPLE_2D(u_swell, uv + drift).rg - .5;
                vec2 b = SAMPLE_2D(u_swell, vec2(-uv.x,uv.y)*.61 - drift.yx).rg - .5;
                vec2 slope = a + .59*b;
                p += slope * u_amplitude * wet.r * vec2(.51,1.);
                float sun = 1. - smoothstep(.0,.245,abs(p.x-.738 + slope.x*.084));
                float sparkle = smoothstep(.248,.39,slope.y + .14*sun - .11*abs(slope.x));
                glint = wet.r * (vec3(1.,1.,.83) * sparkle*(.25 + sun*.37)
                      + vec3(.114,.145,.164)*slope.y*(.38+wet.g));
                glint += vec3(.07,.09,.045) * wet.b * smoothstep(.0,.23, abs(a.x-b.y)) * .62;
            }
            vec3 color = SAMPLE_2D(u_base, p).rgb + glint;
            float sunlight = smoothstep(.77,.99,v_uv.y) * (1. - smoothstep(.0,.25,abs(v_uv.x-.738)));
            color += vec3(.018,.014,.007)*sunlight*sin(.76*u_time);
            FRAG_COLOR = vec4(color, 1.);
        }
    `,
    combine: wave + `
        uniform sampler2D u_state, u_water;
        uniform vec2 u_texel;
        uniform vec3 u_pointer, u_burst;
        uniform float u_time, u_strength, u_pixel;
        const vec2 aspect = vec2(1.777778,1.);
        float heightAt(vec2 p) { return unpackPair(SAMPLE_2D(u_state,p).rg); }
        // 얇은 막의 각도에 따른 간섭색과 반사, 투과한 배경의 굴절을 각각 계산합니다.
        vec3 bubble(vec3 under, vec2 p, vec2 center, float radius, float phase) {
            vec2 difference = (center - u_pointer.xy) * aspect;
            center += .39 * difference / aspect * (1.-smoothstep(.0, radius+.155, length(difference))) * u_pointer.z;
            vec2 q = (p - center)*aspect/radius;
            float d = dot(q,q);
            if (d > 1.08) return under;
            float z = sqrt(max(0.,1.-d));
            float edge = clamp(u_pixel / radius, .002, .18);
            float film = pow(1.-z,1.36);
            vec2 warped = center + q * (radius/aspect) * (.67 + .29*pow(d, 2.));
            vec3 refracted = SAMPLE_2D(u_water,warped).rgb;
            vec2 sphere = vec2(.5 + .45*q.x, .5 - .52*q.y*z*1.65);
            vec3 reflected = SAMPLE_2D(u_water,sphere).rgb;
            vec3 tint = .57 + .43*cos(6.28*(1.-z + .21*q.y + .026*u_time) + phase + vec3(1.8,4.,.5));
            vec3 layer = mix(mix(under, refracted, .66),reflected,.16+.69*film);
            layer *= vec3(.94,.994,1.) - (.13+.19*film)*(1.-tint);
            layer += tint*(.036 + film*.25);
            vec3 n = vec3(q,z);
            float top = max(0., dot(n,vec3(-.446,.65,.617)));
            float side = max(0., dot(n,vec3(.691,-.645,.326)));
            float softbox = smoothstep(.79,.982,top) * smoothstep(.13,.34,q.y) * smoothstep(.32,.66,z);
            float rim = smoothstep(.85,1.,d);
            float arc = pow(max(.0,1. - abs(z-.32)),13.) * (.16+.51*max(.0,-q.y));
            layer += vec3(.76,.93,1.) * (softbox*.35 + pow(top,130.)*.88 + pow(side,180.)*.95 + arc);
            layer = mix(layer,vec3(1.),rim*.88);
            return mix(under,layer,1.-smoothstep(1.-2.*edge,1.+edge,d));
        }
        vec3 pearls(vec3 color, vec2 p) {
            float t = u_time;
            vec2 delta = vec2(.007*sin(t*.61), .018*sin(t*.54));
            color = bubble(color,p,vec2(.092,.827)+delta,.065,1.2);
            color = bubble(color,p,vec2(.148,.88)-delta.yx*.35,.020,3.3);
            color = bubble(color,p,vec2(.926,.227)-delta*.8,.079,2.5);
            color = bubble(color,p,vec2(.855,.185)-delta*.52,.025,.44);
            color = bubble(color,p,vec2(.043,.316)-delta.yx*.4,.032,4.4);
            color = bubble(color,p,vec2(.886,.819)+delta*.4,.038,1.9);
            // 작은 기포는 고정 수의 셀만 검사합니다. 화면 개수에 비례한 루프가 없습니다.
            vec2 shift = vec2(.032*sin(t*.31),t*.025);
            vec2 cells = (p*aspect-shift)*5.4;
            vec2 cell = floor(cells);
            float seed = fract(dot(fract(cell*.1863),cell.yx+vec2(8.31,9.76)));
            vec2 anchor = (cell + .5 + .27*sin(vec2(seed*45.+t*.55,seed*12.7)))/5.4;
            if (seed > .48) color = bubble(color,p,(anchor+shift)/aspect,.0045 + .013*seed*seed,seed*6.);
            return color;
        }
        void main() {
            vec2 dx = vec2(u_texel.x,0.), dy = vec2(0.,u_texel.y);
            vec2 slope = vec2(heightAt(v_uv+dx) - heightAt(v_uv-dx),heightAt(v_uv+dy) - heightAt(v_uv-dy));
            vec2 p = v_uv - slope/aspect * (.152*u_strength);
            vec3 color = SAMPLE_2D(u_water, p).rgb;
            color = pearls(color,p);
            color += vec3(.72,1.,1.) * dot(slope,vec2(-.97,1.63))*u_strength;
            // 이동 흔적은 파동장에 남기고 클릭의 첫 고리만 해상도에 독립적으로 강조합니다.
            float elapsed = u_burst.z;
            if (elapsed < 1.25) {
                vec2 q = (v_uv - u_burst.xy)*aspect;
                float d = length(q);
                float r = .012 + .205 * (1. - exp(-1.6*elapsed));
                float ring = exp(-pow(abs((d-r)*280.),2.)) + .42*exp(-pow(abs((d-r*.82)*245.),2.));
                float energy = (1. - smoothstep(.0,1.25,elapsed));
                color = mix(color,vec3(.95,1.,1.),.71*ring*energy);
                color -= vec3(.27,.18,.055)*energy*exp(-abs(d-r-.005)*280.);
            }
            FRAG_COLOR = vec4(color,1.);
        }
    `
});
