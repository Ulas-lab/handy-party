// Auszug aus three.js für die 3D-Ansicht. Bauen (three 0.188.0 daneben entpackt):
// esbuild three-auszug.js --bundle --minify --target=chrome90 --format=iife --global-name=Drei --legal-comments=inline --outfile=../../app/src/main/assets/www/3d/three.js
export { WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, WebGLRenderTarget, Vector2, Vector3, Color, Object3D, Group, Mesh, InstancedMesh, Points, BufferGeometry, BufferAttribute, InstancedBufferAttribute, Float32BufferAttribute, BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, TorusGeometry, RingGeometry, CircleGeometry, ShaderMaterial, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, MeshStandardMaterial, CanvasTexture, HemisphereLight, DirectionalLight, FogExp2, ACESFilmicToneMapping, PCFShadowMap, RepeatWrapping, LinearFilter, SRGBColorSpace, AdditiveBlending, DoubleSide, BackSide, DynamicDrawUsage, HalfFloatType } from 'three';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
