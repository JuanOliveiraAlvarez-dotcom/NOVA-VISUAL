// Solo las piezas de three.js que usa la escena de la portada.
// Regenerar vendor/three.custom.min.js (ver README, sección «three.js»).
export {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Points,
  IcosahedronGeometry, TorusGeometry, PlaneGeometry, BufferGeometry, BufferAttribute,
  ShaderMaterial, CanvasTexture, Vector2, Vector3, Color, Quaternion,
  AdditiveBlending, NormalBlending, LinearSRGBColorSpace, NoColorSpace, DoubleSide, FrontSide
} from 'three';
