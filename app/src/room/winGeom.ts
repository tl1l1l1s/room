/* 방 파일(room.glb)의 창, 창턱, 벽걸이와 같은 값이어야 한다. 창밖 풍경, 그늘, 몰딩, 벽 장식이 이 값을 함께 쓴다. */
export const WIN_RECT = { x0: -1.5, x1: 0.6, y0: 2.6865, y1: 4.3015 };
export const SILL_TOP = WIN_RECT.y0;
/** 창밖 풍경을 배치한 기준 창. 창의 크기가 바뀌어도 풍경이 늘어나지 않는다. */
export const WIN_OLD = { x0: -1.2, x1: 0.6, y0: 2.6865, y1: 4.2215 };
export const WIN_CX = (WIN_RECT.x0 + WIN_RECT.x1) / 2, WIN_CY = (WIN_RECT.y0 + WIN_RECT.y1) / 2, WIN_W = WIN_RECT.x1 - WIN_RECT.x0, WIN_H = WIN_RECT.y1 - WIN_RECT.y0;
/** 벽걸이가 기준 위치(x -1.97)에서 옮겨 간 거리 */
export const HOOK_DX = -0.25;
export const HOOK_X = -1.97 + HOOK_DX;
