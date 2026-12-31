// The component of each home page a site can choose. src/lib/homepage.mjs names them.
import { navigation } from '../lib/site-config';
import type { HomeLayout } from '../lib/homepage.mjs';
import HomeBlog from './HomeBlog.astro';
import HomePhotography from './HomePhotography.astro';

const components: Record<HomeLayout, typeof HomePhotography> = {
	photography: HomePhotography,
	blog: HomeBlog,
};

export const HomePage = components[navigation.layout];
