import * as THREE from 'three';

/* 방 모델(room.glb)과 같은 좌표를 쓴다 */
import { QS } from './env';
const SEAT_QX = parseFloat(QS.get('seatx') ?? '');
const SEAT_DX = Math.max(-0.5, Math.min(0.5, isNaN(SEAT_QX) ? 0.06 : SEAT_QX));      // must match the chair slot in room.glb; trial offset: ?seatx=0.12
export const SEAT = new THREE.Vector3(-0.5 + SEAT_DX, 1.07, -1.75);
export const AV_YAW = 2.2;
export const LAP_AT = new THREE.Vector3(0, 1.6, -2.95);
export const LAP_YAW = 0.35;
export const FWD = new THREE.Vector3(Math.sin(AV_YAW), 0, -Math.cos(AV_YAW));
export const LFT = new THREE.Vector3(0, 1, 0).cross(FWD);
export const UP = new THREE.Vector3(0, 1, 0);
export const AV_ROT = Math.PI - AV_YAW;
export const HEAD_AT = SEAT.clone().add(new THREE.Vector3(0, 1.58, 0));
export const HIP_LIFT = 0.15;
