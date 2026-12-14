import {useEffect,useState} from 'react';
export function useSiteSettings(){
 const [settings,setSettings]=useState({logo:'',phone:'1800-209-4234',whatsapp:'+91 98200 44234'});
 useEffect(()=>{let active=true;const load=()=>{fetch((import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/+$/,'')+'/site-settings',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(active)setSettings(v)}).catch(()=>{});};load();window.addEventListener('site-settings-updated',load);window.addEventListener('focus',load);return()=>{active=false;window.removeEventListener('site-settings-updated',load);window.removeEventListener('focus',load)}},[]);
 return settings;
}
