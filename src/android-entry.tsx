import {createRoot} from 'react-dom/client';
import {RouterProvider} from '@tanstack/react-router';
import {getRouter} from './router';
import './styles.css';
import {saveNativeBlob} from './lib/native-platform';
const root=document.getElementById('root');if(!root)throw Error('Missing application root');
createRoot(root).render(<RouterProvider router={getRouter()}/>);
document.addEventListener('click',e=>{const a=(e.target as HTMLElement|null)?.closest('a[download]') as HTMLAnchorElement|null;if(!a||!a.href.startsWith('data:'))return;e.preventDefault();void fetch(a.href).then(r=>r.blob()).then(b=>saveNativeBlob(b,a.download)).catch(err=>window.alert(String(err)));});
