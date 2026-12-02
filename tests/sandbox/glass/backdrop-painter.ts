import type { GlassTheme } from '$lib/glass';

export type SandboxBackdropMode =
	'fluido' | 'bolhas' | 'crepusculo' | 'equipes' | 'laboratorio' | 'liso';

export function paintBackdropCanvas(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	mode: SandboxBackdropMode,
	theme: GlassTheme,
	customImage?: HTMLImageElement | null
): void {
	const isDark = theme === 'dark';
	ctx.clearRect(0, 0, width, height);

	if (customImage && customImage.complete && customImage.naturalWidth > 0) {
		const imgRatio = customImage.naturalWidth / customImage.naturalHeight;
		const boxRatio = width / Math.max(1, height);
		let drawW = width;
		let drawH = height;
		let drawX = 0;
		let drawY = 0;
		if (imgRatio > boxRatio) {
			drawW = height * imgRatio;
			drawX = (width - drawW) * 0.5;
		} else {
			drawH = width / imgRatio;
			drawY = (height - drawH) * 0.5;
		}
		ctx.drawImage(customImage, drawX, drawY, drawW, drawH);
		return;
	}

	if (mode === 'bolhas') {
		ctx.fillStyle = isDark ? '#140e05' : '#faf4eb';
		ctx.fillRect(0, 0, width, height);

		const bubbles: ReadonlyArray<{ x: number; y: number; r: number; color: string }> = [
			{
				x: 0.16,
				y: 0.72,
				r: 34,
				color: isDark ? 'rgba(112, 78, 212, 0.32)' : 'rgba(76, 43, 177, 0.22)'
			},
			{ x: 0.34, y: 0.38, r: 42, color: 'rgba(226, 147, 29, 0.28)' },
			{
				x: 0.56,
				y: 0.64,
				r: 28,
				color: isDark ? 'rgba(240, 100, 73, 0.3)' : 'rgba(229, 152, 139, 0.28)'
			},
			{
				x: 0.78,
				y: 0.28,
				r: 38,
				color: isDark ? 'rgba(112, 78, 212, 0.28)' : 'rgba(76, 43, 177, 0.2)'
			},
			{ x: 0.86, y: 0.78, r: 24, color: 'rgba(226, 147, 29, 0.24)' }
		];
		for (const b of bubbles) {
			ctx.beginPath();
			ctx.arc(width * b.x, height * b.y, b.r, 0, Math.PI * 2);
			ctx.fillStyle = b.color;
			ctx.fill();
		}
		return;
	}

	if (mode === 'liso') {
		ctx.fillStyle = isDark ? '#140e05' : '#faf4eb';
		ctx.fillRect(0, 0, width, height);
		const vig = ctx.createRadialGradient(
			width * 0.5,
			height * 0.35,
			width * 0.08,
			width * 0.5,
			height * 0.5,
			width * 0.78
		);
		vig.addColorStop(0, isDark ? 'rgba(226, 147, 29, 0.08)' : 'rgba(255, 255, 255, 0.45)');
		vig.addColorStop(1, 'rgba(0, 0, 0, 0)');
		ctx.fillStyle = vig;
		ctx.fillRect(0, 0, width, height);
		return;
	}

	if (mode === 'crepusculo') {
		const sky = ctx.createLinearGradient(0, 0, width, height * 0.65);
		if (isDark) {
			sky.addColorStop(0, '#2a1a4e');
			sky.addColorStop(0.45, '#593368');
			sky.addColorStop(0.78, '#c46a2b');
			sky.addColorStop(1, '#e8a84b');
		} else {
			sky.addColorStop(0, '#8d72d6');
			sky.addColorStop(0.42, '#e89e78');
			sky.addColorStop(0.76, '#f6c36d');
			sky.addColorStop(1, '#faf4eb');
		}
		ctx.fillStyle = sky;
		ctx.fillRect(0, 0, width, height);

		const sun = ctx.createRadialGradient(
			width * 0.74,
			height * 0.32,
			10,
			width * 0.74,
			height * 0.32,
			width * 0.42
		);
		sun.addColorStop(0, 'rgba(255, 245, 214, 0.92)');
		sun.addColorStop(0.35, 'rgba(240, 163, 45, 0.48)');
		sun.addColorStop(1, 'rgba(240, 163, 45, 0)');
		ctx.fillStyle = sun;
		ctx.fillRect(0, 0, width, height);

		ctx.beginPath();
		ctx.moveTo(0, height * 0.54);
		ctx.lineTo(width * 0.14, height * 0.34);
		ctx.lineTo(width * 0.28, height * 0.46);
		ctx.lineTo(width * 0.44, height * 0.29);
		ctx.lineTo(width * 0.62, height * 0.49);
		ctx.lineTo(width * 0.78, height * 0.37);
		ctx.lineTo(width * 0.92, height * 0.47);
		ctx.lineTo(width, height * 0.41);
		ctx.lineTo(width, height);
		ctx.lineTo(0, height);
		ctx.closePath();
		ctx.fillStyle = isDark ? '#1a120b' : '#3a2717';
		ctx.fill();

		const water = ctx.createLinearGradient(0, height * 0.54, 0, height);
		water.addColorStop(0, isDark ? 'rgba(20, 14, 5, 0.45)' : 'rgba(60, 40, 25, 0.25)');
		water.addColorStop(1, isDark ? '#0e0903' : '#2f2114');
		ctx.fillStyle = water;
		ctx.fillRect(0, height * 0.56, width, height * 0.44);

		ctx.fillStyle = isDark ? 'rgba(255, 224, 178, 0.24)' : 'rgba(255, 244, 218, 0.35)';
		for (let i = 0; i < 8; i++) {
			const y = height * (0.6 + i * 0.048);
			const w = width * (0.28 + (i % 3) * 0.12);
			const x = width * (0.58 - i * 0.05);
			ctx.fillRect(x, y, w, 2.5);
		}
		return;
	}

	if (mode === 'equipes') {
		ctx.fillStyle = isDark ? '#140e05' : '#faf4eb';
		ctx.fillRect(0, 0, width, height);

		const diag = ctx.createLinearGradient(0, 0, width, height);
		diag.addColorStop(0, isDark ? 'rgba(112, 78, 212, 0.58)' : 'rgba(76, 43, 177, 0.28)');
		diag.addColorStop(0.5, isDark ? 'rgba(226, 147, 29, 0.45)' : 'rgba(226, 147, 29, 0.32)');
		diag.addColorStop(1, isDark ? 'rgba(240, 100, 73, 0.52)' : 'rgba(229, 152, 139, 0.36)');
		ctx.fillStyle = diag;
		ctx.fillRect(0, 0, width, height);

		ctx.fillStyle = isDark ? '#704ed4' : '#4c2bb1';
		ctx.fillRect(width * 0.08, 0, 26, height);
		ctx.fillStyle = '#e2931d';
		ctx.fillRect(width * 0.48, 0, 34, height);
		ctx.fillStyle = isDark ? '#f06449' : '#e5988b';
		ctx.fillRect(width * 0.84, 0, 26, height);

		ctx.fillStyle = isDark ? 'rgba(253, 236, 216, 0.2)' : 'rgba(39, 22, 2, 0.14)';
		ctx.fillRect(0, height * 0.22, width, 10);
		ctx.fillRect(0, height * 0.64, width, 10);
		return;
	}

	ctx.fillStyle = isDark ? '#140e05' : '#faf4eb';
	ctx.fillRect(0, 0, width, height);

	const warmGlow = ctx.createLinearGradient(0, 0, width, height);
	warmGlow.addColorStop(0, isDark ? 'rgba(226, 147, 29, 0.14)' : 'rgba(226, 147, 29, 0.12)');
	warmGlow.addColorStop(1, isDark ? 'rgba(112, 78, 212, 0.18)' : 'rgba(76, 43, 177, 0.1)');
	ctx.fillStyle = warmGlow;
	ctx.fillRect(0, 0, width, height);

	ctx.strokeStyle = isDark ? 'rgba(253, 236, 216, 0.14)' : 'rgba(39, 22, 2, 0.12)';
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (let x = 0; x <= width; x += 36) {
		ctx.moveTo(x + 0.5, 0);
		ctx.lineTo(x + 0.5, height);
	}
	for (let y = 0; y <= height; y += 36) {
		ctx.moveTo(0, y + 0.5);
		ctx.lineTo(width, y + 0.5);
	}
	ctx.stroke();

	const bar = ctx.createLinearGradient(0, 0, width, 0);
	bar.addColorStop(0, isDark ? '#704ed4' : '#4c2bb1');
	bar.addColorStop(0.5, '#e2931d');
	bar.addColorStop(1, isDark ? '#f06449' : '#e5988b');
	ctx.fillStyle = bar;
	ctx.globalAlpha = isDark ? 0.55 : 0.45;
	ctx.fillRect(0, height * 0.16, width, 18);
	ctx.fillRect(0, height * 0.58, width, 14);
	ctx.globalAlpha = 1;
}
