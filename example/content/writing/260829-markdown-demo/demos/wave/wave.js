export const wavePath = (amplitude, frequency) => Array.from({ length: 301 }, (_, step) => {
	const x = step * 2;
	const y = 100 - amplitude * Math.sin((x / 600) * frequency * 2 * Math.PI);
	return `${step ? 'L' : 'M'}${x} ${y.toFixed(2)}`;
}).join('');
