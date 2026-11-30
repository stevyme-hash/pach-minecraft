export function animateWater(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWaveEnabled = { value: 1 };
    material.userData.waterShader = shader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\nuniform float uTime;\nuniform float uWaveEnabled;\nvarying vec3 vWaterWorldPosition;"
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vec3 waterBase = (modelMatrix * vec4(transformed, 1.0)).xyz;
      float wave = sin(waterBase.x * 0.62 + uTime * 0.85) + cos(waterBase.z * 0.53 - uTime * 0.72);
      transformed.y += wave * 0.045 * uWaveEnabled;
      vWaterWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      "#include <common>\nuniform float uTime;\nvarying vec3 vWaterWorldPosition;"
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float waterFresnel = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
      float ripple = sin(vWaterWorldPosition.x * 0.8 + vWaterWorldPosition.z * 0.33 + uTime * 0.8) * 0.5 +
        sin(vWaterWorldPosition.z * 0.72 - vWaterWorldPosition.x * 0.25 - uTime * 0.55) * 0.5;
      outgoingLight *= vec3(0.70, 0.89, 1.04);
      outgoingLight = mix(outgoingLight, vec3(0.30, 0.62, 0.78), waterFresnel * 0.28);
      outgoingLight *= 1.0 + ripple * 0.045;
      #include <opaque_fragment>`
    );
  };
  material.customProgramCacheKey = () => "pocket-water-v3";
}

export function updateWater(material, time, enabled) {
  const shader = material.userData.waterShader;
  if (!shader) return;
  shader.uniforms.uTime.value = time;
  shader.uniforms.uWaveEnabled.value = enabled ? 1 : 0;
}
