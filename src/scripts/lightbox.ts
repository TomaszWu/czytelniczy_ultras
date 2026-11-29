import PhotoSwipeLightbox from 'photoswipe/lightbox';
import 'photoswipe/style.css';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

for (const gallery of document.querySelectorAll<HTMLElement>('[data-gallery]')) {
  const lightbox = new PhotoSwipeLightbox({
    gallery,
    children: 'a[data-lightbox]',
    pswpModule: () => import('photoswipe'),
    showHideAnimationType: reduced ? 'none' : 'zoom',
    zoomAnimationDuration: reduced ? false : 250,
    // Pozwala powiększyć tekst na zdjęciu błędu nawet ponad jego rozmiar naturalny.
    maxZoomLevel: 4,
    secondaryZoomLevel: 1.5,
    closeTitle: 'Zamknij (Esc)',
    zoomTitle: 'Powiększ',
    arrowPrevTitle: 'Poprzednie',
    arrowNextTitle: 'Następne',
    errorMsg: 'Nie udało się wczytać zdjęcia',
  });
  lightbox.addFilter('domItemData', (item, element) => {
    item.alt = element.querySelector('img')?.alt ?? '';
    return item;
  });
  lightbox.init();
}
