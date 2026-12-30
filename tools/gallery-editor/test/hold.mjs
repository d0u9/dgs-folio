/**
 * Runs inside a page and gives it `hold(part)`, which keeps back the answers of the addresses that end
 * with `part`. It returns the function that lets them arrive and waits until the page has taken them.
 */
export const allowHolding = () => {
	const send = window.fetch;
	window.hold = (part) => {
		let release;
		const held = new Promise((resolve) => { release = resolve; });
		window.fetch = async (...args) => {
			const response = await send(...args);
			if (String(args[0]).endsWith(part)) await held;
			return response;
		};
		return async () => {
			window.fetch = send;
			release();
			await new Promise((resolve) => { setTimeout(resolve, 100); });
		};
	};
};
