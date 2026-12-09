/**
 * UNO Digital Edition — Card Physics & Stack Pose Engine
 * Spring-damped card flight with parabolic 3D lift + deterministic messy-stack resting poses.
 */

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const customRestPoses = new Map();

/**
 * Stores a player's exact placement offset & rotation for a discarded card.
 */
export function setCardRestPose(cardId, pose) {
  if (cardId && pose) {
    customRestPoses.set(String(cardId), {
      dx: Math.max(-22, Math.min(22, Math.round(pose.dx || 0))),
      dy: Math.max(-22, Math.min(22, Math.round(pose.dy || 0))),
      rot: Math.max(-25, Math.min(25, Math.round(pose.rot || 0))),
    });
  }
}

/**
 * Deterministic resting offset & rotation for a card in the Discard pile.
 * @param {string} cardId
 * @returns {{ dx: number, dy: number, rot: number }}
 */
export function getCardRestPose(cardId = 'card') {
  const custom = customRestPoses.get(String(cardId));
  if (custom) return custom;
  const h = hashString(String(cardId));
  const dx = ((h % 13) - 6); // -6..6 px
  const dy = (((h >>> 5) % 13) - 6); // -6..6 px
  const rot = (((h >>> 10) % 33) - 16); // -16..16 deg
  return { dx, dy, rot };
}

/**
 * Animates a card flying from `fromRect` to `toRect` using spring-damped physics
 * and a parabolic arc for 3D lift & dynamic shadow.
 */
export function animateCardFlight({
  imgSrc,
  fromRect,
  toRect,
  startRot = 0,
  targetRot = 0,
  arcHeight = 65,
  stiffness = 135,
  damping = 17,
  onLand = null,
}) {
  if (!fromRect || !toRect || (fromRect.width === 0 && fromRect.height === 0) || typeof document === 'undefined') {
    onLand?.();
    return;
  }

  const baseWidth = 92;
  const baseHeight = baseWidth * (86 / 56);
  const startScale = Math.min(1.15, Math.max(0.25, (fromRect.width || baseWidth) / baseWidth));
  const endScale =
    toRect.width > 0 && toRect.width <= 120
      ? Math.min(1.15, Math.max(0.25, toRect.width / baseWidth))
      : 0.96;

  let x = fromRect.left + (fromRect.width - baseWidth) / 2;
  let y = fromRect.top + (fromRect.height - baseHeight) / 2;
  const targetX = toRect.left + (toRect.width - baseWidth) / 2;
  const targetY = toRect.top + (toRect.height - baseHeight) / 2;

  const el = document.createElement('div');
  el.className = 'uno-card flying-card';
  el.style.width = `${baseWidth}px`;
  el.style.left = '0px';
  el.style.top = '0px';
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${startRot}deg) scale(${startScale.toFixed(3)})`;
  el.innerHTML = `<img src="${imgSrc}" alt="" />`;
  document.body.appendChild(el);

  let vx = 0;
  let vy = 0;
  let rot = startRot;
  let vr = 0;

  const totalDist = Math.hypot(targetX - x, targetY - y) || 1;
  let lastTime = performance.now();

  function step(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const dx = targetX - x;
    const dy = targetY - y;
    const dr = targetRot - rot;

    vx = (vx + dx * stiffness * dt) * Math.exp(-damping * dt);
    vy = (vy + dy * stiffness * dt) * Math.exp(-damping * dt);
    vr = (vr + dr * stiffness * dt) * Math.exp(-damping * dt);

    x += vx * dt;
    y += vy * dt;
    rot += vr * dt;

    const remDist = Math.hypot(targetX - x, targetY - y);
    const progress = Math.max(0, Math.min(1, 1 - remDist / totalDist));
    const lift = Math.sin(progress * Math.PI) * arcHeight;
    const interpScale = startScale + (endScale - startScale) * progress;
    const scale = interpScale + (lift / Math.max(1, arcHeight)) * 0.12;
    const shadowBlur = 14 + lift * 0.45;
    const shadowY = 8 + lift * 0.35;

    el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y - lift).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    el.style.boxShadow = `0 ${shadowY.toFixed(0)}px ${shadowBlur.toFixed(0)}px rgba(0, 0, 0, 0.55)`;

    if (remDist < 1.2 && Math.hypot(vx, vy) < 12) {
      el.remove();
      onLand?.();
      return;
    }
    requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
}

let activeDragCleanup = null;

/**
 * Cleans up any active lifted card clone (e.g. before re-rendering the player's hand).
 */
export function clearActiveCardDrag() {
  if (activeDragCleanup) {
    const fn = activeDragCleanup;
    activeDragCleanup = null;
    fn();
  }
  if (typeof document !== 'undefined') {
    document.querySelectorAll('.uno-card.drag-clone').forEach((el) => el.remove());
  }
}

/**
 * Attaches physics-based grab-and-drag ("cubit & geser") to a card in hand.
 * Supports tap/drag/flick to play (if playable) and horizontal drag to reorder any card.
 */
export function attachCardDragPhysics(
  cardEl,
  { imgSrc, playable = false, index = 0, getDropTargetEl, getHandEl, onPlay, onReorder }
) {
  let dragging = false;
  let started = false;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastTime = 0;
  let vx = 0;
  let vy = 0;
  let currentRot = 0;
  let clone = null;
  let isTouch = false;
  let longPressTimer = null;
  let longPressActive = false;
  let activePointerId = null;
  let scrollingHand = false;
  let scrollStartLeft = 0;
  let scrollStartX = 0;

  const clearLongPress = () => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const startDragging = (pointerId) => {
    if (dragging || !cardEl.isConnected) return;
    if (activeDragCleanup && activeDragCleanup !== cleanup) {
      activeDragCleanup();
    }
    dragging = true;
    activeDragCleanup = cleanup;
    const rect = cardEl.getBoundingClientRect();
    cardEl.style.opacity = '0';
    clone = document.createElement('div');
    clone.className = 'uno-card flying-card drag-clone';
    clone.style.width = `${rect.width}px`;
    clone.style.left = `${rect.left}px`;
    clone.style.top = `${rect.top}px`;
    clone.innerHTML = `<img src="${imgSrc}" alt="" />`;
    document.body.appendChild(clone);
    if (pointerId !== null && pointerId !== undefined) {
      try {
        cardEl.setPointerCapture?.(pointerId);
      } catch {
        // Ignore if pointer is no longer active on this element
      }
    }
  };

  const resetSiblings = () => {
    const handEl = getHandEl?.();
    if (!handEl) return;
    handEl.querySelectorAll('.uno-card').forEach((el) => {
      el.style.transform = '';
    });
  };

  const onWindowPointerUp = (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    handleRelease(e);
  };

  const onWindowPointerCancel = (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    cleanup();
  };

  const onWindowBlur = () => {
    cleanup();
  };

  const cleanup = () => {
    clearLongPress();
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerCancel);
    window.removeEventListener('blur', onWindowBlur);
    if (activeDragCleanup === cleanup) {
      activeDragCleanup = null;
    }
    const dropEl = getDropTargetEl?.();
    dropEl?.classList.remove('drop-target-active');
    resetSiblings();
    if (clone) {
      clone.remove();
      clone = null;
    }
    cardEl.style.opacity = '';
    dragging = false;
    started = false;
    longPressActive = false;
    isTouch = false;
    activePointerId = null;
    scrollingHand = false;
  };

  cardEl.addEventListener('dragstart', (e) => e.preventDefault());
  cardEl.addEventListener('contextmenu', (e) => e.preventDefault());

  cardEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isTouch = e.pointerType === 'touch';
    activePointerId = e.pointerId;
    longPressActive = false;
    started = true;
    dragging = false;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    lastTime = performance.now();
    vx = 0;
    vy = 0;

    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    window.addEventListener('blur', onWindowBlur);

    if (!isTouch) {
      e.preventDefault();
      try {
        cardEl.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    } else {
      clearLongPress();
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        if (started && !dragging && cardEl.isConnected) {
          longPressActive = true;
          navigator.vibrate?.(15);
          startDragging(activePointerId);
          if (clone) {
            clone.style.transform = 'translate3d(0px, -8px, 0) scale(1.12)';
            clone.style.boxShadow = '0 22px 40px rgba(0, 0, 0, 0.65)';
          }
        }
      }, 350);
    }
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (!started) return;
    if (scrollingHand) {
      const handEl = getHandEl?.();
      if (handEl) {
        handEl.scrollLeft = scrollStartLeft - (e.clientX - scrollStartX);
      }
      return;
    }
    const now = performance.now();
    const dt = Math.max(0.008, (now - lastTime) / 1000);
    vx = (e.clientX - lastX) / dt;
    vy = (e.clientY - lastY) / dt;
    lastX = e.clientX;
    lastY = e.clientY;
    lastTime = now;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!dragging && Math.hypot(dx, dy) >= 8) {
      clearLongPress();
      if (isTouch) {
        if (dy < -16 && Math.abs(dy) > Math.abs(dx) * 1.4) {
          startDragging(e.pointerId);
        } else if (Math.abs(dx) >= Math.abs(dy)) {
          const handEl = getHandEl?.();
          scrollingHand = true;
          scrollStartLeft = handEl?.scrollLeft || 0;
          scrollStartX = e.clientX;
          if (handEl) {
            handEl.scrollLeft = scrollStartLeft - (e.clientX - scrollStartX);
          }
          return;
        } else {
          started = false;
          isTouch = false;
          activePointerId = null;
          return;
        }
      } else {
        startDragging(e.pointerId);
      }
    }

    if (dragging && clone) {
      currentRot = Math.max(-22, Math.min(22, vx * 0.035));
      clone.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${currentRot.toFixed(1)}deg) scale(1.12)`;
      clone.style.boxShadow = '0 22px 40px rgba(0, 0, 0, 0.65)';

      if (playable) {
        const dropEl = getDropTargetEl?.();
        if (dropEl) {
          const dr = dropEl.getBoundingClientRect();
          const over =
            e.clientX >= dr.left - 24 &&
            e.clientX <= dr.right + 24 &&
            e.clientY >= dr.top - 24 &&
            e.clientY <= dr.bottom + 24;
          dropEl.classList.toggle('drop-target-active', over || dy < -90);
        }
      }

      const handEl = getHandEl?.();
      if (handEl && onReorder) {
        const hr = handEl.getBoundingClientRect();
        if (e.clientY >= hr.top - 30 && e.clientY <= hr.bottom + 30) {
          const siblings = Array.from(handEl.querySelectorAll('.uno-card'));
          const stepW = (cardEl.offsetWidth || 88) + 8;
          let insertBefore = siblings.findIndex((el) => {
            const sr = el.getBoundingClientRect();
            return e.clientX < sr.left + sr.width / 2;
          });
          if (insertBefore === -1) insertBefore = siblings.length;
          const targetIdx = insertBefore > index ? insertBefore - 1 : insertBefore;
          siblings.forEach((el, i) => {
            if (i === index) return;
            if (targetIdx > index && i > index && i <= targetIdx) {
              el.style.transform = `translateX(${-stepW}px)`;
            } else if (targetIdx < index && i >= targetIdx && i < index) {
              el.style.transform = `translateX(${stepW}px)`;
            } else {
              el.style.transform = '';
            }
          });
        } else {
          resetSiblings();
        }
      }
    }
  });

  const handleRelease = (e) => {
    clearLongPress();
    if (scrollingHand) {
      cleanup();
      return;
    }
    if (!started) return;
    started = false;
    if (!dragging) {
      cleanup();
      if (playable) onPlay?.(cardEl, null);
      return;
    }

    const dy = e.clientY - startY;
    const dropEl = getDropTargetEl?.();
    let overDrop = playable && (dy < -90 || vy < -400);
    if (playable && dropEl) {
      const dr = dropEl.getBoundingClientRect();
      if (
        e.clientX >= dr.left - 24 &&
        e.clientX <= dr.right + 24 &&
        e.clientY >= dr.top - 24 &&
        e.clientY <= dr.bottom + 24
      ) {
        overDrop = true;
      }
    }

    const releaseRect = clone?.getBoundingClientRect();

    if (overDrop && playable) {
      cleanup();
      onPlay?.(cardEl, releaseRect ? { rect: releaseRect, rot: currentRot } : null);
      return;
    }

    // Check horizontal reorder inside player hand before resetting parted siblings
    const handEl = getHandEl?.();
    if (handEl && onReorder) {
      const hr = handEl.getBoundingClientRect();
      if (e.clientY >= hr.top - 30 && e.clientY <= hr.bottom + 30) {
        const siblings = Array.from(handEl.querySelectorAll('.uno-card'));
        const stepW = (cardEl.offsetWidth || 88) + 8;
        let insertBefore = siblings.findIndex((el) => {
          const sr = el.getBoundingClientRect();
          return e.clientX < sr.left + sr.width / 2;
        });
        if (insertBefore === -1) insertBefore = siblings.length;
        const toIndex = insertBefore > index ? insertBefore - 1 : insertBefore;
        if (toIndex !== index) {
          const targetEl = siblings[Math.min(toIndex, siblings.length - 1)];
          const tr = targetEl?.getBoundingClientRect();
          const slotRect = tr
            ? {
                left: tr.left + (toIndex > index ? stepW : -stepW),
                top: tr.top,
                width: tr.width,
                height: tr.height,
              }
            : null;
          if (clone) {
            clone.remove();
            clone = null;
          }
          started = false;
          dragging = false;
          if (releaseRect && slotRect) {
            cardEl.style.opacity = '0';
            animateCardFlight({
              imgSrc,
              fromRect: releaseRect,
              toRect: slotRect,
              arcHeight: 16,
              stiffness: 190,
              damping: 20,
              onLand: () => {
                cleanup();
                onReorder(index, toIndex);
              },
            });
          } else {
            cleanup();
            onReorder(index, toIndex);
          }
          return;
        }
      }
    }

    cleanup();

    if (releaseRect) {
      cardEl.style.opacity = '0';
      animateCardFlight({
        imgSrc,
        fromRect: releaseRect,
        toRect: cardEl.getBoundingClientRect(),
        arcHeight: 20,
        onLand: () => {
          cardEl.style.opacity = '';
        },
      });
    }
  };

  cardEl.addEventListener('pointerup', handleRelease);
  cardEl.addEventListener('pointercancel', cleanup);
  cardEl.addEventListener('lostpointercapture', () => {
    if (dragging) cleanup();
  });
}

/**
 * Animates dealing/drawing multiple cards one-by-one with staggered physics flights.
 * @param {object} opts
 * @param {Array<{ toRect: DOMRect, arcHeight?: number }>} opts.items
 */
export function animateDealSequence({
  items = [],
  imgSrc,
  fromRect,
  staggerMs = 130,
  onEachLaunch = null,
  onAllLand = null,
}) {
  if (!items.length || !fromRect) {
    onAllLand?.();
    return;
  }
  let landed = 0;
  items.forEach((item, i) => {
    setTimeout(() => {
      onEachLaunch?.(i);
      animateCardFlight({
        imgSrc,
        fromRect,
        toRect: item.toRect,
        arcHeight: item.arcHeight ?? 55,
        onLand: () => {
          landed++;
          if (landed === items.length) {
            onAllLand?.();
          }
        },
      });
    }, i * staggerMs);
  });
}

/**
 * Attaches physics-based drag-to-draw ("tarik dari Draw") on the Draw pile button.
 */
export function attachDrawPileDragPhysics(drawBtnEl, { getCardBackSrc, canDraw, getHandEl, onDraw }) {
  let started = false;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastTime = 0;
  let vx = 0;
  let vy = 0;
  let currentRot = 0;
  let clone = null;

  const cleanup = () => {
    if (clone) {
      clone.remove();
      clone = null;
    }
    started = false;
    dragging = false;
  };

  drawBtnEl.addEventListener('dragstart', (e) => e.preventDefault());

  drawBtnEl.addEventListener('pointerdown', (e) => {
    if ((e.button !== 0 && e.pointerType === 'mouse') || !canDraw?.()) return;
    e.preventDefault();
    started = true;
    dragging = false;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    lastTime = performance.now();
    vx = 0;
    vy = 0;
    drawBtnEl.setPointerCapture?.(e.pointerId);
  });

  drawBtnEl.addEventListener('pointermove', (e) => {
    if (!started) return;
    const now = performance.now();
    const dt = Math.max(0.008, (now - lastTime) / 1000);
    vx = (e.clientX - lastX) / dt;
    vy = (e.clientY - lastY) / dt;
    lastX = e.clientX;
    lastY = e.clientY;
    lastTime = now;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!dragging && Math.hypot(dx, dy) >= 10) {
      dragging = true;
      const stackEl = drawBtnEl.querySelector('.pile-stack') || drawBtnEl;
      const rect = stackEl.getBoundingClientRect();
      clone = document.createElement('div');
      clone.className = 'uno-card flying-card';
      clone.style.width = `${rect.width}px`;
      clone.style.left = `${rect.left}px`;
      clone.style.top = `${rect.top}px`;
      clone.innerHTML = `<img src="${getCardBackSrc()}" alt="" />`;
      document.body.appendChild(clone);
    }

    if (dragging && clone) {
      const rot = Math.max(-22, Math.min(22, vx * 0.035));
      clone.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rot.toFixed(1)}deg) scale(1.08)`;
      clone.style.boxShadow = '0 22px 40px rgba(0, 0, 0, 0.65)';
    }
  });

  const handleRelease = (e) => {
    clearLongPress();
    if (scrollingHand) {
      cleanup();
      return;
    }
    if (!started) return;
    started = false;
    if (!dragging) {
      cleanup();
      onDraw?.(null);
      return;
    }

    const dy = e.clientY - startY;
    const handEl = getHandEl?.();
    let overHand = dy > 45 || vy > 300;
    if (handEl) {
      const hr = handEl.getBoundingClientRect();
      if (e.clientY >= hr.top - 30) overHand = true;
    }

    const releaseRect = clone?.getBoundingClientRect();
    cleanup();

    if (overHand) {
      onDraw?.(releaseRect);
    } else if (releaseRect) {
      const stackEl = drawBtnEl.querySelector('.pile-stack') || drawBtnEl;
      animateCardFlight({
        imgSrc: getCardBackSrc(),
        fromRect: releaseRect,
        toRect: stackEl.getBoundingClientRect(),
        arcHeight: 20,
      });
    }
  };

  drawBtnEl.addEventListener('pointerup', handleRelease);
  drawBtnEl.addEventListener('pointercancel', cleanup);
}

/**
 * Flies a card face-down from Draw pile to `toRect`, then flips it 180deg in 3D to reveal `frontImgSrc`.
 */
export function animateCardDrawAndFlip({
  backImgSrc,
  frontImgSrc,
  fromRect,
  toRect,
  arcHeight = 55,
  onComplete = null,
}) {
  if (!fromRect || !toRect) {
    onComplete?.();
    return;
  }

  animateCardFlight({
    imgSrc: backImgSrc,
    fromRect,
    toRect,
    arcHeight,
    onLand: () => {
      const stage = document.createElement('div');
      stage.className = 'flip-card-stage';
      stage.style.width = `${toRect.width || 88}px`;
      stage.style.left = `${toRect.left}px`;
      stage.style.top = `${toRect.top}px`;
      stage.innerHTML = `
        <div class="flip-card-inner">
          <div class="flip-face"><img src="${backImgSrc}" alt="" /></div>
          <div class="flip-face flip-face-front"><img src="${frontImgSrc}" alt="" /></div>
        </div>
      `;
      document.body.appendChild(stage);

      const inner = stage.querySelector('.flip-card-inner');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          inner?.classList.add('is-flipped');
        });
      });

      setTimeout(() => {
        stage.remove();
        onComplete?.();
      }, 380);
    },
  });
}

/**
 * Animates scooping cards from the bottom of the Discard pile, flipping them face-down,
 * and flying them in a staggered spring-damped arc into the Draw pile.
 */
export function animateDiscardReshuffle({
  fromRect,
  toRect,
  backImgSrc,
  cardCount = 8,
  onLaunch = null,
  onDone = null,
}) {
  if (!fromRect || !toRect || (fromRect.width === 0 && fromRect.height === 0) || typeof document === 'undefined') {
    onDone?.();
    return;
  }

  const visualCount = Math.min(10, Math.max(4, Math.ceil(cardCount / 4)));
  const staggerMs = 45;
  let completed = 0;

  onLaunch?.();

  for (let i = 0; i < visualCount; i++) {
    setTimeout(() => {
      const scoopRect = {
        left: fromRect.left + (i % 2 === 0 ? -10 : 10),
        top: fromRect.top + 14 + (i % 3) * 3,
        width: fromRect.width,
        height: fromRect.height,
      };
      const startRot = (i - visualCount / 2) * 4;
      const targetRot = ((i % 3) - 1) * 3;

      animateCardFlight({
        imgSrc: backImgSrc,
        fromRect: scoopRect,
        toRect,
        startRot,
        targetRot,
        arcHeight: 75 + (i % 3) * 12,
        stiffness: 150,
        damping: 18,
        onLand: () => {
          completed++;
          if (completed >= visualCount) {
            onDone?.();
          }
        },
      });
    }, i * staggerMs);
  }
}

const activeBoxAnims = new WeakMap();

/**
 * Spring-physics 3D open/close animation for the UNO box and its preview cards.
 */
export function animateUnoBoxToggle({ boxEl, previewEl, isOpening, onMidpoint, onDone }) {
  if (!boxEl) {
    onMidpoint?.();
    onDone?.();
    return;
  }

  const prevCancel = activeBoxAnims.get(boxEl);
  if (prevCancel) prevCancel();

  let cancelled = false;
  let rafId = null;
  const timers = [];
  activeBoxAnims.set(boxEl, () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
    for (const id of timers) clearTimeout(id);
  });

  // Disable CSS transition during JS spring loop
  const prevTransition = boxEl.style.transition;
  boxEl.style.transition = 'none';

  let pos = 0;
  let vel = isOpening ? 2.4 : -1.8;
  const target = 1;
  const stiffness = 260;
  const damping = 16;
  let midpointFired = false;
  let cardsAnimated = false;
  let lastTime = performance.now();

  const animateCardsIn = () => {
    if (!previewEl) return;
    previewEl.style.transition = 'none';
    previewEl.style.transformOrigin = 'top center';
    previewEl.style.maxHeight = '0px';
    previewEl.style.paddingTop = '0px';
    previewEl.style.paddingBottom = '0px';
    previewEl.style.opacity = '0';
    previewEl.style.transform = 'translateY(-12px) scale(0.85, 0.4)';
    void previewEl.offsetHeight;
    previewEl.style.transition =
      'max-height 320ms cubic-bezier(0.22, 1, 0.36, 1), padding 320ms cubic-bezier(0.22, 1, 0.36, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out';
    previewEl.style.maxHeight = '220px';
    previewEl.style.paddingTop = '';
    previewEl.style.paddingBottom = '';
    previewEl.style.opacity = '1';
    previewEl.style.transform = 'translateY(0) scale(1)';

    const mouthRect = boxEl.getBoundingClientRect();
    const mx = mouthRect.left + mouthRect.width / 2;
    const my = mouthRect.top + mouthRect.height / 2;
    const cards = previewEl.querySelectorAll('.mp-preview-card');
    cards.forEach((card, idx) => {
      const cardRect = card.getBoundingClientRect();
      const cx = cardRect.left + cardRect.width / 2;
      const cy = cardRect.top + cardRect.height / 2;
      const dx = mx - cx;
      const dy = my - cy;

      card.style.opacity = '0';
      card.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.32)`;
      card.style.transition = 'none';
      const delay = idx * 45;
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          card.style.transition =
            'transform 480ms cubic-bezier(0.22, 1.2, 0.36, 1), opacity 240ms ease-out';
          card.style.opacity = '1';
          card.style.transform = 'translate(0, 0) scale(1)';
        }, delay)
      );
    });
  };

  let closeDelayMs = 0;
  if (!isOpening && previewEl) {
    const mouthRect = boxEl.getBoundingClientRect();
    const mx = mouthRect.left + mouthRect.width / 2;
    const my = mouthRect.top + mouthRect.height / 2;
    const cards = previewEl.querySelectorAll('.mp-preview-card');
    cards.forEach((card, idx) => {
      const cardRect = card.getBoundingClientRect();
      const cx = cardRect.left + cardRect.width / 2;
      const cy = cardRect.top + cardRect.height / 2;
      const dx = mx - cx;
      const dy = my - cy;
      const delay = (cards.length - 1 - idx) * 35;
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          card.style.transition =
            'transform 360ms cubic-bezier(0.4, 0, 0.8, 0.6), opacity 260ms ease-in';
          card.style.opacity = '0';
          card.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.25)`;
        }, delay)
      );
    });
    if (cards.length > 0) {
      closeDelayMs = (cards.length - 1) * 35 + 360;
    }
    const collapseAt = Math.max(0, closeDelayMs - 160);
    timers.push(
      setTimeout(() => {
        if (cancelled) return;
        previewEl.style.transformOrigin = 'top center';
        previewEl.style.transition =
          'max-height 260ms ease-in, padding 260ms ease-in, transform 260ms cubic-bezier(0.4, 0, 0.8, 0.6), opacity 220ms ease-in';
        previewEl.style.maxHeight = '0px';
        previewEl.style.paddingTop = '0px';
        previewEl.style.paddingBottom = '0px';
        previewEl.style.opacity = '0';
        previewEl.style.transform = 'translateY(-18px) scale(0.65, 0.15)';
      }, collapseAt)
    );
  }

  const step = (now) => {
    if (cancelled) return;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    const force = (target - pos) * stiffness;
    vel = (vel + force * dt) * Math.exp(-damping * dt);
    pos += vel * dt;

    if (!midpointFired && pos >= (isOpening ? 0.35 : 0.4)) {
      midpointFired = true;
      onMidpoint?.();
      if (isOpening && !cardsAnimated) {
        cardsAnimated = true;
        requestAnimationFrame(animateCardsIn);
      }
    }

    if (isOpening) {
      const rotY = 18 * pos;
      const rotX = -8 * pos;
      const liftY = -10 * Math.sin(Math.min(pos, 1.2) * Math.PI);
      const scale = 1 + 0.04 * pos;
      boxEl.style.transform = `translateY(${liftY.toFixed(2)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
    } else {
      const rotY = 18 * (1 - pos);
      const rotX = -8 * (1 - pos);
      const squash = 1 + 0.04 * (1 - pos) - 0.06 * Math.sin(Math.min(pos, 1) * Math.PI);
      boxEl.style.transform = `rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) scale(${squash.toFixed(4)})`;
    }

    const settled = Math.abs(target - pos) < 0.004 && Math.abs(vel) < 0.02;
    if (settled) {
      boxEl.style.transition = prevTransition;
      boxEl.style.transform = '';
      if (previewEl) {
        previewEl.style.transition = '';
        previewEl.style.transformOrigin = '';
        previewEl.style.maxHeight = '';
        previewEl.style.paddingTop = '';
        previewEl.style.paddingBottom = '';
        previewEl.style.opacity = '';
        previewEl.style.transform = '';
      }
      activeBoxAnims.delete(boxEl);
      onDone?.();
      return;
    }

    rafId = requestAnimationFrame(step);
  };

  if (closeDelayMs > 0) {
    timers.push(
      setTimeout(() => {
        if (cancelled) return;
        lastTime = performance.now();
        rafId = requestAnimationFrame(step);
      }, closeDelayMs)
    );
  } else {
    rafId = requestAnimationFrame(step);
  }
}
