import { view } from '@forge/bridge';
import { render } from 'preact';
import '../styles.css';
import { Panel } from './Panel';

void view.theme.enable();
render(<Panel />, document.getElementById('app')!);
