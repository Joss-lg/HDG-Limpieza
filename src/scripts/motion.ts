/*
  Animaciones de la página con GSAP y ScrollTrigger (pedidas por el cliente). Este es el único lugar donde
  se registran los plugins; Scene.astro, Hero.astro y Lightbox.astro importan gsap y ScrollTrigger de aquí.

  - Hero: al cargar, el título aparece letra por letra (0.03 s por letra); después aparecen el subtítulo
    y el botón (fade y 20px). El frasco 3D y su movimiento con el scroll están en Hero.astro.
  - Títulos de sección (todos los h2, también el de la Sección 5, y el nombre del pie): aparecen letra por
    letra al entrar en pantalla, una sola vez, sin scrub y sin máscaras (las palabras nunca se parten).
  - Párrafos: aparecen palabra por palabra al entrar en pantalla, 0.04 s entre palabras, una sola vez, sin
    scrub (el texto no cambia; SplitText lo deja legible completo para lectores de pantalla).
  - Contenido (filas, botones, tarjetas, datos de contacto): entra desde abajo, escalonado.
  - Fotos: su recorte (clip-path) se abre de abajo hacia arriba; después, paralaje leve (la foto se mueve
    un 10% más lento que el scroll dentro de su marco; la mitad en celular).
  - Tarjetas de servicios: entran una tras otra (0.12 s); con mouse, al pasar el cursor suben 8px, su foto
    hace zoom 1.04 y se inclinan hasta 8° siguiendo el cursor; al salir vuelven.
  - Botón de teléfono (celular): entra con escala desde 0 al cargar y pulsa suavemente cada 4 s.
  - Transición entre secciones: una capa del color de la sección anterior cubre la primera pantalla de
    la siguiente y su recorte (clip-path) sube. La Sección 1 no la lleva: ahí el clip-path es solo para la
    foto, nunca para el botón. Entre la Sección 1 y Servicios, una franja azul profundo entra desde la izquierda.

  Estilo "video de presentación" (pedido por el cliente, con los colores actuales), todo con scrub:
  - Sección 1: el título empieza grande (1.5 veces) y se reduce a su tamaño mientras sube con el scroll;
    la foto crece desde un recuadro al centro hasta su marco completo (clip-path).
  - Servicios: cada foto empieza como una franja angosta al centro y se abre a su ancho (clip-path),
    con un zoom hacia dentro de la foto.
  - Galería (escritorio y tablet): la sección se fija y las cuatro fotos pasan de derecha a izquierda en
    una fila; la del centro se ve completa y las de los lados, más chicas. En celular queda como estaba.
  - Pie: la foto se abre desde el centro como una cortina (clip-path) y el nombre se reduce a su tamaño.
  Ninguno oculta contenido: el punto de partida siempre deja ver una parte.

  Regla de seguridad (pedida por el cliente): ningún contenido queda oculto si el script falla o si una
  animación no se dispara. Los estados iniciales ocultos (opacity 0, clip-path, máscaras) solo los pone
  GSAP, ya cargado; la hoja de estilos no oculta nada. Y cada elemento oculto tiene un tiempo máximo: si
  está en pantalla y a los 3 s no se ha revelado, se muestra en su estado final (guard, abajo).

  Solo se animan transform y opacity (y clip-path en fotos y transiciones). Con movimiento reducido no hay
  fijado, recorrido, bucle, paralaje ni máscaras, y nada se oculta: todo se ve completo y en su lugar.
  Todo vive en un gsap.matchMedia(), que se revierte solo al cambiar de tamaño o de preferencia, y al salir.
*/
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

export { gsap, ScrollTrigger };

const html = document.documentElement;
const ease = 'power3.out';
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

/* ---------------------------------------------------------------- regla de seguridad: máximo 3 s oculto */
const SAFETY_MS = 3000;
type Guard = { targets: Element[]; show: () => void; isShown: () => boolean; timer?: number };
const guards = new Map<Element, Map<string, Guard>>();
const opaque = (targets: Element[]) => () => targets.every((t) => Number(gsap.getProperty(t, 'opacity')) > 0.99);

// a los 3 s en pantalla: si sigue oculto y nada lo está animando, se muestra; si se está animando, se le da
// 1.5 s más y después se muestra de todos modos
const check = (g: Guard, last = false) => {
	if (g.isShown()) return;
	if (!last && g.targets.some((t) => gsap.isTweening(t))) {
		g.timer = window.setTimeout(() => check(g, true), 1500);
		return;
	}
	g.show();
};

const watcher = new IntersectionObserver((entries) => {
	for (const entry of entries) {
		for (const g of guards.get(entry.target)?.values() ?? []) {
			clearTimeout(g.timer);
			g.timer = entry.isIntersecting ? window.setTimeout(() => check(g), SAFETY_MS) : undefined;
		}
	}
});

// el (lo que se observa en pantalla), key (qué animación), targets (lo oculto), show (estado final)
const guard = (el: Element, key: string, targets: Element[], show: () => void, isShown: () => boolean = opaque(targets)) => {
	let byKey = guards.get(el);
	if (!byKey) guards.set(el, (byKey = new Map()));
	clearTimeout(byKey.get(key)?.timer);
	byKey.set(key, { targets, show, isShown });
	watcher.unobserve(el);
	watcher.observe(el);
};

const clearGuards = () => {
	guards.forEach((byKey) => byKey.forEach((g) => clearTimeout(g.timer)));
	guards.clear();
	watcher.disconnect();
};

/* ---------------------------------------------------------------- qué se anima */
// las fotos con máscara y paralaje, y el marco que las recorta
const photoFrames = () =>
	$$('#calidad .split__photo, #servicios .panel, #galeria .wall__item, #contacto .contact__photo').filter((f) => f.querySelector('img'));

// fotos que se abren con el scroll (scrub) en lugar del revelado de una sola vez
const SCRUB_FRAMES = '#calidad .split__photo, #servicios .panel';

// párrafos que aparecen palabra por palabra (los capítulos de Expertos los muestra su propio momento)
const paragraphs = () =>
	$$(
		[
			'main > section:not(.hero):not(#expertos):not(#testimonios) .section-head > p',
			'#servicios .card p',
			'#contacto .contact-lines__address',
			'#testimonios .scene3d__lead',
		].join(','),
	);

// secciones con transición: cada una se descubre bajo una capa del color de la anterior (no la Sección 1)
// (el pie no: lo descubre su cortina)
const wipeSections = () => $$('main > section:not(.hero):not(#calidad)');

// títulos de sección letra por letra
const headings = () => $$('main > section:not(.hero) h2, footer .closing__name');

const contentItems = () =>
	$$(
		[
			'main > section:not(.hero):not(#expertos):not(#testimonios) .section-head > :not(h2):not(.deco-line):not(p)',
			'#calidad .rows > li',
			'#calidad .btn-row',
			'#contacto .contact-lines > p:not(.contact-lines__address)',
			'#contacto .contact__photo',
			'footer .closing__logo',
			'footer .closing__contact > p',
			'footer .closing__links',
		].join(','),
	);

const mm = gsap.matchMedia();

mm.add(
	{
		motion: '(prefers-reduced-motion: no-preference)',
		reduce: '(prefers-reduced-motion: reduce)',
		small: '(max-width: 767px)',
	},
	(context) => {
		const { reduce, small } = context.conditions as { motion: boolean; reduce: boolean; small: boolean };

		/* ---------------------------------------------------------------- movimiento reducido: nada se oculta */
		if (reduce) return;

		html.classList.add('gs-motion');
		const lift = small ? 20 : 32;
		// lo que se deshace al revertir (context.add(fn) ejecutaría fn en el acto: se guarda aquí)
		const cleanups: (() => void)[] = [clearGuards];

		/* ---------------------------------------------------------------- hero */
		const hero = document.querySelector<HTMLElement>('.hero--full');
		if (hero) {
			// al cargar: el título aparece letra por letra, 0.03 s por letra (cada palabra sigue entera en su
			// bloque .hwm, así no se parte entre renglones)
			const h1 = hero.querySelector<HTMLElement>('h1');
			const letters = h1 ? SplitText.create(h1, { type: 'chars' }).chars : [];
			gsap.fromTo(letters, { opacity: 0, y: '0.25em' }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.03, ease, delay: 0.15 });
			// después del título, al cargar: el subtítulo y el botón aparecen con fade y 20px (sin scroll)
			const heroLate = $$('.hero__lead, .btn-row', hero);
			gsap.set(heroLate, { y: 20, opacity: 0 });
			gsap.to(heroLate, { y: 0, opacity: 1, duration: 0.9, stagger: 0.12, ease, delay: 0.15 + letters.length * 0.03 * 0.7 });
			guard(hero, 'hero', [...letters, ...heroLate], () => {
				gsap.killTweensOf([...letters, ...heroLate]);
				gsap.set(letters, { opacity: 1, y: 0 });
				gsap.set(heroLate, { y: 0, opacity: 1 });
			});
		}

		/* ---------------------------------------------------------------- botón de teléfono */
		const fab = document.querySelector('.call-fab');
		if (fab) {
			gsap
				.timeline({ delay: 0.9 })
				.fromTo(fab, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: 'back.out(1.8)' })
				.add(
					gsap
						.timeline({ repeat: -1, repeatDelay: 4, delay: 4 })
						.to(fab, { scale: 1.08, duration: 0.35, ease: 'sine.inOut' })
						.to(fab, { scale: 1, duration: 0.5, ease: 'sine.inOut' }),
				);
			guard(fab, 'fab', [fab], () => gsap.set(fab, { scale: 1, opacity: 1 }));
		}

		/* ---------------------------------------------------------------- transición entre secciones */
		// la capa cubre la primera pantalla de la sección con el fondo de la anterior y se recoge hacia
		// arriba; el contenido de esa pantalla espera (holdFor) a que se retire.
		const wipes = new Map<Element, gsap.core.Tween>();
		const WIPE = 0.85;
		const colorOf = (el: Element | null): string => {
			const c = el ? getComputedStyle(el).backgroundColor : '';
			return c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent' ? c : getComputedStyle(document.body).backgroundColor;
		};
		wipeSections().forEach((sec) => {
			const prev = sec.matches('footer') ? document.querySelector('main > section:last-of-type') : sec.previousElementSibling;
			// la franja es azul profundo: su capa va en el azul marino
			const v = (name: string, fb: string) => getComputedStyle(html).getPropertyValue(name).trim() || fb;
			let color = prev?.matches('.band') ? v('--p-inv-bg', '#16283c') : colorOf(prev);
			// si la anterior tiene el mismo fondo, la capa usa el gris de superficie para que se note
			if (color === colorOf(sec)) color = v('--p-surface', '#eaebea');
			const wipe = document.createElement('span');
			wipe.className = 'sec-wipe';
			wipe.setAttribute('aria-hidden', 'true');
			wipe.style.background = color;
			sec.prepend(wipe);
			// el recorte sube desde abajo: el fondo nuevo se abre de abajo hacia arriba
			const tw = gsap.fromTo(
				wipe,
				{ clipPath: 'inset(0% 0% 0% 0%)' },
				{
					clipPath: 'inset(0% 0% 100% 0%)',
					duration: WIPE,
					ease: 'power3.inOut',
					paused: true,
					onComplete: () => void (wipe.style.visibility = 'hidden'),
				},
			);
			wipes.set(sec, tw);
			const st = ScrollTrigger.create({ trigger: sec, start: 'top 92%', once: true, onEnter: () => void tw.play() });
			guard(
				sec,
				'wipe',
				[wipe],
				() => {
					st.kill();
					tw.progress(1);
					wipe.style.visibility = 'hidden';
				},
				() => tw.progress() === 1,
			);
			cleanups.push(() => wipe.remove());
		});

		/* ---------------------------------------------------------------- franja azul entre la Sección 1 y Servicios */
		$$('.band__fill').forEach((fill) => {
			const tw = gsap.fromTo(
				fill,
				{ xPercent: -101 },
				{ xPercent: 0, duration: 1.2, ease: 'power3.inOut', scrollTrigger: { trigger: fill, start: 'top 92%', once: true } },
			);
			guard(
				fill.parentElement ?? fill,
				'band',
				[fill],
				() => {
					tw.scrollTrigger?.kill();
					tw.progress(1);
				},
				() => gsap.getProperty(fill, 'xPercent') === 0,
			);
		});

		// segundos que un elemento espera para que se retire la capa de su sección (solo en su primera pantalla)
		const holdFor = (el: Element) => {
			const sec = el.closest('main > section, footer.closing');
			const tw = sec && wipes.get(sec);
			if (!sec || !tw || tw.progress() === 1) return 0;
			const offset = el.getBoundingClientRect().top - sec.getBoundingClientRect().top;
			if (offset > innerHeight) return 0;
			return (tw.isActive() ? WIPE - tw.time() : WIPE) * 0.75;
		};

		/* ---------------------------------------------------------------- títulos letra por letra */
		// una sola vez al entrar en pantalla, sin scrub; cada palabra queda entera (las letras van dentro de su
		// palabra), sin máscaras
		headings().forEach((el) => {
			SplitText.create(el, {
				type: 'words,chars',
				autoSplit: true,
				onSplit: (self) => {
					const chars = self.chars;
					gsap.set(chars, { opacity: 0, yPercent: 30 });
					const st = ScrollTrigger.create({
						trigger: el,
						start: 'top 88%',
						once: true,
						onEnter: () =>
							void gsap.to(chars, { opacity: 1, yPercent: 0, duration: 0.5, stagger: 0.025, ease, delay: holdFor(el) }),
					});
					guard(el, 'chars', chars, () => {
						st.kill();
						gsap.killTweensOf(chars);
						gsap.set(chars, { opacity: 1, yPercent: 0 });
					});
					return st;
				},
			});
		});

		/* ---------------------------------------------------------------- párrafos palabra por palabra */
		// una sola vez al entrar en pantalla, 0.04 s entre palabras, sin scrub
		paragraphs().forEach((el) => {
			SplitText.create(el, {
				// el párrafo de la Sección 5 también se divide en letras: Scene.astro las desvanece al paso del frasco
				type: el.matches('#testimonios .scene3d__lead') ? 'words,chars' : 'words',
				autoSplit: true,
				onSplit: (self) => {
					const words = self.words;
					gsap.set(words, { y: '0.35em', opacity: 0 });
					const st = ScrollTrigger.create({
						trigger: el,
						start: 'top 90%',
						once: true,
						onEnter: () =>
							void gsap.to(words, { y: 0, opacity: 1, duration: 0.6, stagger: 0.04, ease, delay: 0.1 + holdFor(el) }),
					});
					guard(el, 'words', words, () => {
						st.kill();
						gsap.killTweensOf(words);
						gsap.set(words, { y: 0, opacity: 1 });
					});
					return st;
				},
			});
		});

		/* ---------------------------------------------------------------- línea decorativa de Servicios */
		$$('.deco-line').forEach((line) => {
			const tw = gsap.fromTo(
				line,
				{ scaleX: 0 },
				{ scaleX: 1, duration: 1.1, ease: 'power2.inOut', delay: 0.25, scrollTrigger: { trigger: line, start: 'top 90%', once: true } },
			);
			guard(
				line,
				'line',
				[line],
				() => {
					tw.scrollTrigger?.kill();
					tw.progress(1);
				},
				() => gsap.getProperty(line, 'scaleX') === 1,
			);
		});

		/* ---------------------------------------------------------------- contenido escalonado */
		const reveal = (els: HTMLElement[], y: number, duration: number, stagger: number) => {
			gsap.set(els, { y, opacity: 0 });
			ScrollTrigger.batch(els, {
				start: 'top 90%',
				once: true,
				onEnter: (batch) => gsap.to(batch, { y: 0, opacity: 1, duration, ease, stagger, delay: holdFor(batch[0]), overwrite: 'auto' }),
			});
			els.forEach((el) => guard(el, 'item', [el], () => gsap.set(el, { y: 0, opacity: 1 })));
		};
		reveal(contentItems(), lift, 0.9, 0.1);

		/* ---------------------------------------------------------------- tarjetas de servicios: una tras otra */
		reveal($$('#servicios .card'), lift * 1.5, 1, 0.12);

		/* ---------------------------------------------------------------- fotos: clip-path y paralaje */
		// revelado: el recorte del marco se abre de abajo hacia arriba (clip-path, con las esquinas del marco)
		// paralaje: la foto se mueve un 10% más lento que el scroll dentro de su marco (la mitad en celular),
		// con un tope para que el zoom que lo permite siga siendo leve
		const slow = small ? 0.05 : 0.1;
		photoFrames().forEach((frame, i) => {
			const img = frame.querySelector('img')!;
			const round = getComputedStyle(frame).borderTopLeftRadius || '0px';
			const zoomIn = frame.matches('#servicios .panel');
			if (frame.matches(SCRUB_FRAMES)) {
				// Sección 1: crece desde un recuadro al centro; Servicios: se abre desde una franja angosta al centro
				const from = zoomIn ? 'inset(0% 34% 0% 34%' : 'inset(16% 20% 16% 20%';
				gsap.fromTo(
					frame,
					{ clipPath: `${from} round ${round})` },
					{
						clipPath: `inset(0% 0% 0% 0% round ${round})`,
						ease: 'power1.out',
						scrollTrigger: { trigger: frame, start: 'top 95%', end: 'top 35%', scrub: true },
					},
				);
			}
			const tw = frame.matches(SCRUB_FRAMES)
				? null
				: gsap.fromTo(
				frame,
				{ clipPath: `inset(100% 0% 0% 0% round ${round})` },
				{
					clipPath: `inset(0% 0% 0% 0% round ${round})`,
					duration: 1.2,
					ease: 'power3.inOut',
					delay: (frame.matches('.wall__item') ? (i % 4) * 0.1 : 0.15) + holdFor(frame),
					scrollTrigger: { trigger: frame, start: 'top 85%', once: true },
					clearProps: 'clipPath',
				},
			);
			if (tw)
				guard(
					frame,
					'clip',
					[frame],
					() => {
						tw.scrollTrigger?.kill();
						tw.progress(1);
						frame.style.clipPath = '';
					},
					() => frame.style.clipPath === '',
				);
			// celular: sin paralaje (el scroll no mueve fotos en cada cuadro); las fotos se abren igual al aparecer
			if (small) return;
			const travel = () => Math.min(((innerHeight + frame.offsetHeight) * slow) / 2, frame.offsetHeight * 0.09);
			const base = () => 1 + (travel() * 2) / Math.max(frame.offsetHeight, 1);
			// Servicios: además del paralaje, la foto hace zoom hacia dentro (de 1.25 a su tamaño)
			gsap.fromTo(
				img,
				{ y: () => -travel(), scale: () => base() + (zoomIn ? 0.25 : 0) },
				{
					y: () => travel(),
					scale: () => base(),
					ease: 'none',
					scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
				},
			);
		});

		/* ---------------------------------------------------------------- Sección 1: título grande que se reduce */
		const aboutTitle = document.querySelector<HTMLElement>('#calidad h2');
		if (aboutTitle) {
			// empieza hasta 1.5 veces más grande, pero nunca más ancho que el espacio hasta el borde derecho
			const startScale = () => {
				const r = aboutTitle.getBoundingClientRect();
				const room = (innerWidth - 16 - r.left) / Math.max(aboutTitle.offsetWidth, 1);
				return Math.max(1, Math.min(small ? 1.25 : 1.5, room));
			};
			gsap.fromTo(
				aboutTitle,
				{ scale: startScale },
				{
					scale: 1,
					ease: 'power1.out',
					transformOrigin: '0% 0%',
					scrollTrigger: { trigger: aboutTitle, start: 'top 98%', end: 'top 30%', scrub: true, invalidateOnRefresh: true },
				},
			);
		}

		/* ---------------------------------------------------------------- galería: fila horizontal fijada */
		// escritorio y tablet: la sección se fija mientras la fila de fotos pasa de derecha a izquierda; cada
		// foto se ve completa al centro y más chica a los lados (solo transform). En celular queda la cuadrícula.
		const gallery = document.querySelector<HTMLElement>('#galeria');
		const wall = gallery?.querySelector<HTMLElement>('.wall');
		if (gallery && wall && !small) {
			gallery.classList.add('gallery--track');
			const items = $$('.wall__item', wall);
			const focus = () => {
				const mid = innerWidth / 2;
				items.forEach((it) => {
					const r = it.getBoundingClientRect();
					const d = Math.min(1, Math.abs(r.left + r.width / 2 - mid) / (innerWidth * 0.6));
					gsap.set(it, { scale: 1 - 0.22 * d, opacity: 1 - 0.35 * d });
				});
			};
			const track = gsap.to(wall, {
				x: () => -(wall.scrollWidth - innerWidth),
				ease: 'none',
				scrollTrigger: {
					trigger: gallery,
					start: 'top top',
					end: () => `+=${Math.max(0, wall.scrollWidth - innerWidth)}`,
					pin: true,
					scrub: true,
					invalidateOnRefresh: true,
					// se calcula antes que las secciones de abajo, que dependen del espacio que agrega al fijarse
					refreshPriority: 1,
					onUpdate: focus,
					onRefresh: focus,
				},
			});
			focus();
			cleanups.push(() => {
				track.scrollTrigger?.kill();
				gsap.set(items, { clearProps: 'transform,opacity' });
				gallery.classList.remove('gallery--track');
			});
		}

		/* ---------------------------------------------------------------- pie: cortina */
		// la foto (y su velo) se abren desde una franja al centro hasta cubrir el pie; el nombre se reduce a su tamaño
		const closing = document.querySelector<HTMLElement>('footer.closing');
		if (closing) {
			const curtain = $$('.closing__bg, .closing__veil', closing);
			const name = closing.querySelector<HTMLElement>('.closing__name');
			const tl = gsap.timeline({ scrollTrigger: { trigger: closing, start: 'top bottom', end: 'top 15%', scrub: true } });
			tl.fromTo(curtain, { clipPath: 'inset(0% 44% 0% 44%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut' }, 0);
			if (name) tl.fromTo(name, { scale: 1.2 }, { scale: 1, transformOrigin: '0% 50%', ease: 'power1.out' }, 0);
		}

		/* ---------------------------------------------------------------- tarjetas de servicios: hover */
		// solo con mouse (escritorio): la tarjeta sube 8px, su foto hace zoom 1.04 y la tarjeta se inclina hasta
		// 8° siguiendo el cursor (rotationX/rotationY con perspectiva, solo transform); al salir vuelve a 0°
		if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
			const TILT = 8;
			$$('#servicios .card--service').forEach((card) => {
				const zoom = card.querySelector('.lb-trigger');
				gsap.set(card, { transformPerspective: 900, transformOrigin: '50% 50%' });
				const enter = () => {
					gsap.to(card, { y: -8, duration: 0.5, ease, overwrite: 'auto' });
					if (zoom) gsap.to(zoom, { scale: 1.04, duration: 0.9, ease, overwrite: 'auto' });
				};
				const move = (e: MouseEvent) => {
					const r = card.getBoundingClientRect();
					// -1 a 1 desde el centro de la tarjeta, limitado a su borde
					const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
					const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
					gsap.to(card, { rotationY: nx * TILT, rotationX: -ny * TILT, duration: 0.4, ease, overwrite: 'auto' });
				};
				const leave = () => {
					gsap.to(card, { y: 0, rotationX: 0, rotationY: 0, duration: 0.6, ease, overwrite: 'auto' });
					if (zoom) gsap.to(zoom, { scale: 1, duration: 0.9, ease, overwrite: 'auto' });
				};
				card.addEventListener('mouseenter', enter);
				card.addEventListener('mousemove', move);
				card.addEventListener('mouseleave', leave);
				cleanups.push(() => {
					card.removeEventListener('mouseenter', enter);
					card.removeEventListener('mousemove', move);
					card.removeEventListener('mouseleave', leave);
				});
			});
		}

		return () => {
			cleanups.forEach((fn) => fn());
			html.classList.remove('gs-motion');
		};
	},
);

// limpieza al desmontar: al salir de la página (sin la caché de ida y vuelta) se revierten los triggers
addEventListener('pagehide', (e) => {
	if (!e.persisted) mm.revert();
});

// las fuentes cambian la altura de los títulos: se recalculan los puntos de inicio cuando terminan de cargar
document.fonts?.ready.then(() => ScrollTrigger.refresh());
