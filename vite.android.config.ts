import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {resolve} from 'node:path';
export default defineConfig({plugins:[react(),tailwind()],resolve:{alias:{'@':resolve('src')}},base:'/',build:{outDir:'dist-android',emptyOutDir:true,rolldownOptions:{input:resolve('android.html')},target:'chrome100'}});
