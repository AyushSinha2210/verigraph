import { view } from '@forge/bridge';
import { render } from 'preact';
import '../styles.css';
import { App } from './App';

void view.theme.enable();
render(<App />, document.getElementById('app')!);
