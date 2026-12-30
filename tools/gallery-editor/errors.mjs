/** A refusal the page can explain: `code` names its text in the locale catalog and `values` fill it in. */
export class EditorError extends Error {
	constructor(status, code, message, values) {
		super(message);
		Object.assign(this, { status, code, values });
	}
}

// What the file store refuses. It knows nothing of HTTP, so the status is chosen here.
const storeRefusals = new Map([['bundle-exists', 409], ['stale-version', 409]]);

/** The status and the body that answer an error. Only a refusal carries a code to the page. */
export const answerTo = (error) => {
	const status = error instanceof EditorError ? error.status : storeRefusals.get(error?.code);
	const message = error instanceof Error ? error.message : String(error);
	return status ? { status, body: { error: message, code: error.code, values: error.values } } : { status: 500, body: { error: message } };
};
