import * as THREE from "three";

export function createSkyMaterial(textures) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayTexture: { value: textures.day },
      uMoonTexture: { value: textures.moon },
      uSunTexture: { value: textures.sun },
      uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDirection: { value: new THREE.Vector3(0, -1, 0) },
      uDaylight: { value: 1 },
      uEffectsEnabled: { value: 1 },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vSkyDirection;
      varying vec2 vSkyUv;

      void main() {
        vSkyDirection = position;
        vSkyUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uDayTexture;
      uniform sampler2D uMoonTexture;
      uniform sampler2D uSunTexture;
      uniform vec3 uSunDirection;
      uniform vec3 uMoonDirection;
      uniform float uDaylight;
      uniform float uEffectsEnabled;
      uniform float uTime;
      varying vec3 vSkyDirection;
      varying vec2 vSkyUv;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float periodicNoise(vec2 point, vec2 period) {
        vec2 cell = floor(point);
        vec2 f = fract(point);
        f = f * f * (3.0 - 2.0 * f);
        float bottomLeft = hash31(vec3(mod(cell, period), 0.0));
        float bottomRight = hash31(vec3(mod(cell + vec2(1.0, 0.0), period), 0.0));
        float topLeft = hash31(vec3(mod(cell + vec2(0.0, 1.0), period), 0.0));
        float topRight = hash31(vec3(mod(cell + vec2(1.0, 1.0), period), 0.0));
        return mix(mix(bottomLeft, bottomRight, f.x), mix(topLeft, topRight, f.x), f.y);
      }

      void main() {
        vec3 direction = normalize(vSkyDirection);
        float height = max(direction.y, 0.0);
        float gradient = pow(height, 0.72);
        vec3 daySky = mix(vec3(0.66, 0.82, 0.94), vec3(0.16, 0.43, 0.73), gradient);
        vec3 nightSky = mix(vec3(0.025, 0.045, 0.105), vec3(0.004, 0.012, 0.045), gradient);
        vec3 skyColor = mix(nightSky, daySky, uDaylight);
        vec2 dayUv = vec2(fract(vSkyUv.x + 0.75), vSkyUv.y);
        vec3 dayImage = texture2D(uDayTexture, dayUv).rgb;
        float dayLatitude = 1.0 - smoothstep(0.76, 0.93, abs(direction.y));
        float daySeam = smoothstep(0.0, 0.035, min(dayUv.x, 1.0 - dayUv.x));
        skyColor = mix(skyColor, dayImage, dayLatitude * daySeam * uDaylight);

        vec2 cloudPoint = vSkyUv * vec2(8.0, 4.0) + vec2(uTime * 0.12, 0.0);
        float cloudField = periodicNoise(cloudPoint, vec2(8.0, 4.0)) * 0.78 +
          periodicNoise(cloudPoint * 2.0, vec2(16.0, 8.0)) * 0.22;
        float cloudBand = smoothstep(-0.15, 0.03, direction.y) *
          (1.0 - smoothstep(0.94, 0.985, direction.y));
        float clouds = smoothstep(0.52, 0.70, cloudField) * cloudBand;
        vec3 dayCloud = vec3(0.96, 0.98, 1.0) * (0.82 + 0.18 * height);
        vec3 nightCloud = vec3(0.13, 0.18, 0.27);
        vec3 cloudColor = mix(nightCloud, dayCloud, uDaylight);
        float cloudStrength = mix(0.26, 0.48, uDaylight) * uEffectsEnabled;
        skyColor = mix(skyColor, cloudColor, clouds * cloudStrength);

        vec2 starGrid = vSkyUv * vec2(720.0, 360.0);
        vec2 starCell = floor(starGrid);
        vec2 starLocal = fract(starGrid);
        float starSeed = hash31(vec3(starCell, 17.0));
        vec2 starPosition = vec2(
          hash31(vec3(starCell, 31.0)),
          hash31(vec3(starCell, 53.0))
        ) * 0.7 + 0.15;
        float starDistance = length((starLocal - starPosition) * vec2(1.0, 0.8));
        float starShape = 1.0 - smoothstep(0.04, 0.14, starDistance);
        float stars = step(0.985, starSeed) * starShape;
        float starTwinkle = 0.82 + 0.18 * sin(uTime * 1.6 + starSeed * 47.0);
        float starVisibility = (1.0 - smoothstep(0.02, 0.38, uDaylight)) *
          step(0.03, direction.y) * (1.0 - smoothstep(0.96, 0.995, direction.y)) * uEffectsEnabled;
        skyColor += vec3(0.9, 0.94, 1.0) * stars * starTwinkle * starVisibility;

        float horizon = 1.0 - smoothstep(0.0, 0.34, abs(direction.y));
        float twilight = (1.0 - uDaylight) * exp(-abs(uSunDirection.y) * 9.0);
        skyColor = mix(skyColor, vec3(1.0, 0.39, 0.20), horizon * twilight * 0.62 * uEffectsEnabled);

        vec3 sunDirection = normalize(uSunDirection);
        float sunAlignment = max(dot(direction, sunDirection), 0.0);
        float sunHalo = pow(sunAlignment, 24.0) * 0.20;
        vec3 sunReference = abs(sunDirection.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 sunRight = normalize(cross(sunReference, sunDirection));
        vec3 sunUp = cross(sunDirection, sunRight);
        vec2 sunCoord = vec2(dot(direction, sunRight), dot(direction, sunUp)) / 0.04;
        float sunRadius = length(sunCoord);
        vec4 sunImage = texture2D(uSunTexture, sunCoord * 0.5 + 0.5);
        float sunDisk = (1.0 - smoothstep(0.94, 1.0, sunRadius)) * sunImage.a * uDaylight;
        skyColor += vec3(1.0, 0.74, 0.48) * sunHalo * uDaylight * uEffectsEnabled;
        skyColor = mix(skyColor, sunImage.rgb, sunDisk);

        vec3 moonDirection = normalize(uMoonDirection);
        vec3 reference = abs(moonDirection.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 moonRight = normalize(cross(reference, moonDirection));
        vec3 moonUp = cross(moonDirection, moonRight);
        vec2 moonCoord = vec2(dot(direction, moonRight), dot(direction, moonUp)) / 0.034;
        float moonRadius = length(moonCoord);
        vec4 moonImage = texture2D(uMoonTexture, moonCoord * 0.5 + 0.5);
        float moonDisk = (1.0 - smoothstep(0.94, 1.0, moonRadius)) * moonImage.a;
        if (moonDisk > 0.001) {
          vec3 moonColor = moonImage.rgb;
          float moonBrightness = mix(0.30, 1.0, 1.0 - uDaylight);
          skyColor = mix(skyColor, moonColor, moonDisk * moonBrightness);
        }

        gl_FragColor = vec4(skyColor, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    toneMapped: false
  });
}

export function updateSky(material, sunOffset, moonOffset, daylight, effectsEnabled, time) {
  const uniforms = material.uniforms;
  uniforms.uSunDirection.value.copy(sunOffset).normalize();
  uniforms.uMoonDirection.value.copy(moonOffset).normalize();
  uniforms.uDaylight.value = daylight;
  uniforms.uEffectsEnabled.value = effectsEnabled ? 1 : 0;
  uniforms.uTime.value = time;
}
