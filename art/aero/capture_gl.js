/** 개발용 렌더 타깃입니다. 이 파일과 캡처 전용 셰이더는 배포본에 들어가지 않습니다. */
function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

/** 아래쪽이 원점인 GL 좌표와 위쪽이 원점인 제작 좌표를 한 번만 변환합니다. */
function shade(width, height, shader, source) {
    const canvas = surface(width, height);
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
    if (!gl) throw new Error('캡처에는 WebGL 2가 필요합니다.');
    const program = gl.createProgram();
    function compile(type, body) {
        const stage = gl.createShader(type);
        gl.shaderSource(stage, '#version 300 es\nprecision highp float;\n' + body);
        gl.compileShader(stage);
        if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(stage));
        gl.attachShader(program, stage);
        gl.deleteShader(stage);
    }
    compile(gl.VERTEX_SHADER, `
        out vec2 uv;
        void main() {
            vec2 triangle = vec2(gl_VertexID == 1 ? 2 : 0, gl_VertexID == 2 ? 2 : 0);
            uv = vec2(triangle.x, 1.0 - triangle.y);
            gl_Position = vec4(triangle * 2.0 - 1.0, 0., 1.);
        }`);
    compile(gl.FRAGMENT_SHADER, 'in vec2 uv;\nout vec4 frag;\nuniform sampler2D plate;\n' + shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    if (source) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform1i(gl.getUniformLocation(program, 'plate'), 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const out = surface(width, height);
    out.getContext('2d').drawImage(canvas, 0, 0);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return out;
}
