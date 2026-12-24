import { RGB } from "./color";

/**
 * Anything that can receive cubes: the WebGL renderer (CubeRenderer) or the build-time
 * CubeRecorder that bakes static geometry into binary asset files.
 */
export interface CubeSink {
  cube(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: RGB, yaw?: number, glow?: number): void;
}
