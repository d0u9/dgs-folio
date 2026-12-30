import { EditorError } from './errors.mjs';

export const sendJson = (response, status, value) => {
	response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
	response.end(JSON.stringify(value));
};

const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const localAddress = /^(?:::ffff:)?127\.|^::1$/;

/**
 * Refuses what another website could make the browser send. A foreign name that resolves to this
 * machine shows in `Host`, on reads too; a page of another origin shows in `Origin`, which browsers
 * send with every write. A program that is not a browser sends no `Origin` and is let through, but only
 * from this machine: when the development server listens on the network, another device can write any `Host`.
 */
export const requireLocalRequest = ({ method, headers: { host = '', origin }, socket }) => {
	if (!localHost.test(host) || !localAddress.test(socket.remoteAddress ?? '')) throw new EditorError(403, 'foreign-host', 'The Editor answers only on localhost, 127.0.0.1 or [::1]');
	const isRead = ['GET', 'HEAD'].includes(method);
	if (!isRead && origin !== undefined && origin.replace(/^https?:\/\//, '') !== host) throw new EditorError(403, 'foreign-origin', 'The request comes from another website');
};

export const readBody = async (request, maxBytes = 2_000_000) => {
	// Without this each chunk is decoded alone, and a character cut by a chunk boundary is lost.
	request.setEncoding('utf8');
	let body = '';
	for await (const chunk of request) {
		body += chunk;
		if (body.length > maxBytes) throw new EditorError(413, 'request-too-large', 'Request is too large');
	}
	return JSON.parse(body || '{}');
};
