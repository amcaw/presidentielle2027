import './app.css';
import Candidates from './lib/Candidates.svelte';
import { mount } from 'svelte';

const app = mount(Candidates, {
    target: document.getElementById('app'),
});

export default app;
