<svg aria-hidden="true" class="pointer-events-none fixed h-0 w-0 overflow-hidden" focusable="false">
	<defs>
		<filter id="chalk-regular" x="-15%" y="-25%" width="130%" height="260%">
			<feTurbulence
				type="fractalNoise"
				baseFrequency="0.5"
				numOctaves="2"
				seed="7"
				result="edgeNoise"
			/>
			<feDisplacementMap
				in="SourceGraphic"
				in2="edgeNoise"
				scale="2"
				xChannelSelector="R"
				yChannelSelector="G"
				result="rough"
			/>
			<feTurbulence
				type="fractalNoise"
				baseFrequency="0.5"
				numOctaves="3"
				seed="19"
				result="grainNoise"
			/>
			<feColorMatrix
				in="grainNoise"
				type="matrix"
				values="0 0 0 0 1
				        0 0 0 0 1
				        0 0 0 0 1
				        0 0 0 -0.6 1"
				result="grainMask"
			/>
			<feComposite in="rough" in2="grainMask" operator="in" />
		</filter>
		<filter id="chalk-thin" x="-5%" y="-15%" width="110%" height="130%">
			<feTurbulence
				type="fractalNoise"
				baseFrequency="1.0"
				numOctaves="2"
				seed="11"
				result="edgeNoiseThin"
			/>
			<feDisplacementMap
				in="SourceGraphic"
				in2="edgeNoiseThin"
				scale="1"
				xChannelSelector="R"
				yChannelSelector="G"
				result="roughThin"
			/>
			<feTurbulence
				type="fractalNoise"
				baseFrequency="1.33"
				numOctaves="2"
				seed="23"
				result="grainNoiseThin"
			/>
			<feColorMatrix
				in="grainNoiseThin"
				type="matrix"
				values="0 0 0 0 1
				        0 0 0 0 1
				        0 0 0 0 1
				        0 0 0 -0.48 1"
				result="grainMaskThin"
			/>
			<feComposite in="roughThin" in2="grainMaskThin" operator="in" />
		</filter>
	</defs>
</svg>
