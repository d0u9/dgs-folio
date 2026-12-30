// The photographs of a bundle beside its text, to drag into it, add to it and delete from it.
import { el } from './elements.js';
import { sizeLabel } from './photo-size.js';
import { endpoint, text } from './server.js';

/** What a photograph dragged from the panel is called in the drag. */
export const imageDragType = 'application/x-content-image';

export const bundleImageUrl = ({ type, id }, filename) => endpoint(`/content-image?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}&filename=${encodeURIComponent(filename)}`);

export class ImagePanel {
	#panel = document.querySelector('#asset-panel');
	#list = document.querySelector('#asset-list');
	#onDelete;

	/** `onUpload(files)` gets what is dropped or chosen, `onDelete(filename)` the photograph to delete. */
	constructor({ onUpload, onDelete }) {
		this.#onDelete = onDelete;
		this.#panel.addEventListener('dragover', (event) => {
			if (!event.dataTransfer.types.includes('Files')) return;
			event.preventDefault();
			this.#panel.classList.add('is-drop-target');
		});
		this.#panel.addEventListener('dragleave', (event) => { if (!this.#panel.contains(event.relatedTarget)) this.#panel.classList.remove('is-drop-target'); });
		this.#panel.addEventListener('drop', (event) => {
			event.preventDefault();
			this.#panel.classList.remove('is-drop-target');
			onUpload(event.dataTransfer.files);
		});
		const upload = document.querySelector('#image-upload');
		upload.addEventListener('change', async () => { await onUpload(upload.files); upload.value = ''; });
	}

	render(bundle) {
		this.#list.replaceChildren(...bundle.images.map((filename) => this.#row(bundle, filename)));
	}

	#row(bundle, filename) {
		const picture = el('img', { alt: '', src: bundleImageUrl(bundle, filename) });
		const size = el('span', { className: 'image-size' });
		const asset = el('button', { type: 'button', className: 'asset', draggable: true }, picture, el('span', { textContent: filename }), size);
		sizeLabel(size, picture, bundle.bytesOf(filename));
		asset.addEventListener('click', () => {
			this.#list.querySelectorAll('.asset.is-selected').forEach((selected) => selected.classList.remove('is-selected'));
			asset.classList.add('is-selected');
		});
		asset.addEventListener('dragstart', (event) => {
			event.dataTransfer.setData(imageDragType, filename);
			event.dataTransfer.effectAllowed = 'copy';
		});
		const remove = el('button', { type: 'button', className: 'asset-delete', textContent: text('delete'), title: text('content.deleteFile', { filename }) });
		remove.addEventListener('click', () => this.#onDelete(filename));
		return el('div', { className: 'asset-row' }, asset, remove);
	}
}
