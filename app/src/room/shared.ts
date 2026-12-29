import * as THREE from 'three';
import type { Look } from './outside';

export interface Rig { sun: number; sun_c: number[]; win: number; win_c: number[]; fill: number; fill_c: number[]; exposure: number }
export interface RoomInfo {
  rig: Record<'day' | 'cloudy' | 'sunset' | 'night', Rig>;
  scale: number[];
  base: { sunDay: number; sunSet: number; win: number; fill: number };
  slots: Record<string, number[]>;
  lightc: { lamp: number[]; string: number[]; heater: number[]; screen: number[] };
  cup?: number[];
  lampBulb?: number[];
}
export interface NodeExtras { slot?: string; state?: string; emit?: string; tex?: string; kind?: string; glass?: boolean }

export type RoomMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
export interface StateProp { cur: number; first: boolean; meshes: RoomMesh[] }

export const room = { info: null as RoomInfo | null };
/** colour x strength of the eight baked light sources, shared by every room material */
export const RU = { uC: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uShade: { value: new THREE.Vector3(1, 1, 1) }, uShadeK: { value: 0 } };
export type MixKey = Look | 'lamp' | 'string' | 'heater' | 'rain' | 'snow';
export const MIX: Record<MixKey, number> & { first: boolean } = { day: 1, cloudy: 0, sunset: 0, sunsetCloudy: 0, night: 0, lamp: 1, string: 0, heater: 0, rain: 0, snow: 0, first: true };
export const SHOW: Record<string, StateProp> = {};
export const EMIT: Record<string, THREE.ShaderMaterial[]> = {};
export const OWNM: Record<string, THREE.ShaderMaterial[]> = {};
export const EMITC: Record<string, [THREE.Color, number]> = { lamp: [new THREE.Color('#ffbf85'), 7], string: [new THREE.Color('#ffc98a'), 4.5], heater: [new THREE.Color('#ff8a4a'), 3.2], panel: [new THREE.Color('#bfe3d6'), 0.9], ac: [new THREE.Color('#bfe3d6'), 0.55] };
