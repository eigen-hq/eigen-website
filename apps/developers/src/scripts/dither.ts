/**
 * Dither-Feld (Paper Shaders, Apache-2.0): ein langsam fließendes Muster aus eckigen Pixeln, weiß auf
 * Schwarz. Farbe bekommt es in CSS: darüber der Akzentverlauf (multiply), das Ganze per screen auf der
 * Seite: nur die Pixel leuchten, Schwarz verschwindet, das Raster bleibt sichtbar (index.astro, .dither).
 * Läuft nur, solange es im Bild ist (macht die Bibliothek selbst); reduzierte Bewegung: steht still.
 */
import {
	ShaderMount,
	ditheringFragmentShader,
	DitheringShapes,
	DitheringTypes,
	defaultPatternSizing,
	getShaderColorFromString,
	ShaderFitOptions,
} from '@paper-design/shaders';

export function initDither(el: HTMLElement) {
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const px = Number(el.dataset.px ?? 4);
	try {
		new ShaderMount(
			el,
			ditheringFragmentShader,
			{
				u_colorBack: getShaderColorFromString('#000000'),
				u_colorFront: getShaderColorFromString('#ffffff'),
				u_shape: DitheringShapes[(el.dataset.shape as keyof typeof DitheringShapes) ?? 'warp'],
				u_type: DitheringTypes['4x4'],
				u_pxSize: px,
				u_fit: ShaderFitOptions[defaultPatternSizing.fit],
				u_scale: Number(el.dataset.scale ?? defaultPatternSizing.scale),
				u_rotation: defaultPatternSizing.rotation,
				u_originX: defaultPatternSizing.originX,
				u_originY: defaultPatternSizing.originY,
				u_offsetX: defaultPatternSizing.offsetX,
				u_offsetY: defaultPatternSizing.offsetY,
				u_worldWidth: defaultPatternSizing.worldWidth,
				u_worldHeight: defaultPatternSizing.worldHeight,
			},
			undefined,
			still ? 0 : 0.35,
		);
	} catch {
		// Ohne WebGL bleibt nur der Verlauf (siehe CSS).
	}
}
