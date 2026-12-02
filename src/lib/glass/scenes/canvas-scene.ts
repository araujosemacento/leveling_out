import type { GlassCanvasBackdropScene, GlassTheme } from '../types';

/**
 * Cria uma cena de fundo estática ou sob demanda baseada em Canvas 2D.
 */
export function createCanvasBackdropScene(
	key: string,
	render: (ctx: CanvasRenderingContext2D, width: number, height: number, theme: GlassTheme) => void
): GlassCanvasBackdropScene {
	return {
		kind: 'canvas2d',
		key,
		render
	};
}
