# dgs-folio

A framework for bilingual static websites in English and Chinese, built on Astro. It publishes articles,
journals, photograph collections and projects, and brings a local Editor to write and arrange them. The
site's identity, copy and photographs all come from `content/`. Nothing under `src/` belongs to one
particular site, so the same code serves any site.

The repository ships with a complete site of invented content in `example/`: collections, projects and
articles that show every layout.

## Build your own site

Install [Git](https://git-scm.com) and [mise](https://mise.jdx.dev/getting-started.html), then:

```sh
git clone --depth 1 -b example https://github.com/d0u9/dgs-folio.git my-site
cd my-site
mise run setup
```

`my-site` is now yours: a complete site with invented content, no longer connected to this repository. Replace what is
in `content/`, and set the name and address of the site in `content/site.config.jsonc`
([all settings](doc/configuration.md)).

In the same file, `publish` lists the sections your site has, `homepage` decides what its first page looks like, and
`sections` holds the settings of each section. The example opens with a large photograph. For a blog, set
`homepage.layout` to `"blog"`, or choose it under Settings in the Editor: the home page then lists your articles. See
[Choosing a home page](doc/configuration.md#choosing-a-home-page).

| Command | What it does |
| --- | --- |
| `mise run new:journal` | starts a Journal entry |
| `mise run new:writing <name>` | starts an article |
| `mise run preview` | builds the site and shows it at <http://localhost:4321/> |
| `mise run dev` | shows each change while you write, with an Editor at <http://localhost:4321/editor/> |
| `mise run content:edit` | opens the Editor alone, also when a mistake in the configuration keeps the site from starting |
| `mise run update` | takes the newest version of the framework |

`preview` and `dev` take `--port 8080` and `--host 0.0.0.0`; the second shows the site, but never the Editor, to other
devices on your network.

An update can ask for a change in your files. The build then stops and names it, your files stay as they are, and the
[changelog](CHANGELOG.md) says what to change. Commit that change together with the update.

### Putting it online, with Cloudflare as an example

`mise run build` writes the site to `dist/` as plain files. Any host of static files can serve them at the root of an
address: Cloudflare, GitHub Pages, Netlify, or a server of your own. With Cloudflare, for example:

1. Commit your site and push it to a repository of your own on GitHub:

   ```sh
   git add .
   git commit -m "My site"
   git remote add origin https://github.com/<you>/my-site.git
   git push -u origin master
   ```

2. In the [Cloudflare dashboard](https://dash.cloudflare.com), go to **Workers & Pages** > **Create application** >
   **GitHub** and choose that repository. The name is the one in `wrangler.jsonc`, the build command is `pnpm build`.
3. Select **Save and Deploy**. From now on every push to `master` publishes the site.

## Working on the framework

Work happens on `master`, and a push there is a release: every site gets it with its next update. A change that
takes days stays on a branch of its own until it is complete.

```sh
mise run setup
mise run dev:example           # the example site, with this framework
mise run test
mise run test:site             # creates, builds and develops a site as this guide says; needs the network
mise run build:example
```

People start from the branch `example`, which holds what is in `example/` and nothing else. GitHub renews it after every
push to `master`; never commit there.

### With a site of your own

Only for developers of the framework: a site can sit in `site/`, to see every change with real content. It stays a
repository of its own, and this one ignores the directory.

```sh
git clone <address of your site> site
mise run setup
mise run dev:site
```

- `mise run dev:site` makes the site use the framework around it, committed or not. Git sees no difference in either
  repository.
- Commit and push the framework here, and the content inside `site/` or in the Editor.
- Content that needs a new feature waits until the framework is pushed and the site updated to it. The host
  builds with the published framework, not with yours.
- To build with the published framework as the host does, run `pnpm install --force` and `pnpm build` in `site/`.
- `git clean -ffdx` here deletes `site/`, with everything in it that is not pushed.

## Local content editor

Collection, Project, Writing and Journal are all managed in one local editor, at <http://localhost:4321/editor/> while
`mise run dev` runs. It exists only on the development server and never enters the published site. See the
[handbook](tools/gallery-editor/README.md).

## Where content lives

```text
content/site.config.jsonc                      Site-wide configuration and contact details
content/about/                                 About copy, English and Chinese
content/collection/                            Collection
content/journal/                               Journal
content/writing/                               Writing
content/projects/<project>/project.jsonc       Project name, slug, filter tags, volume list
content/projects/<project>/gallery.jsonc       Project gallery order and captions
content/projects/<project>/gallery/            Project gallery photographs
content/projects/<project>/volumes/<volume>/   Book content and photographs
```

Nothing under `src/` belongs to one particular site: someone else only needs to replace `content/`.
A project's directory name is its public address, `/projects/<project>/`. Set `urlSlug` in
`project.jsonc` to keep the address from following the directory name.

## Build output

The build prerenders every English and Chinese page, scales the photographs and converts them to
WebP, then hashes the images in `dist/` with SHA-256. Unreferenced images are deleted, and images
with identical content are reduced to one copy with the references rewritten. Finally it verifies
that every asset exists and that no two images share a hash.

The random covers on the home page, the Collection index and the project entrances, as well as the
gallery, the book interaction and dates in the visitor's own time zone, use small inline scripts
where needed. The site loads no separate client-side JavaScript bundle.

## Documentation

- [Site configuration](doc/configuration.md)
- [What to change after an update](CHANGELOG.md)
- [Publishing content](doc/content-publishing.md)
- [WeChat drafts](doc/wechat-drafts.md)
- [Local content editor](tools/gallery-editor/README.md)
- [Exporting photographs from Lightroom for the web](doc/lightroom-web-export.md)
- [Visual design](doc/design.md)
- [Photograph loading](doc/images.md)
- [Who owns what in the code](doc/ownership.md)
