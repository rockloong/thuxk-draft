// ==UserScript==
// @name         清华拟排课
// @namespace    thu-course-planner
// @version      0.4.3
// @description  清华选课前排课：添加心愿、比较教学班、查看冲突方案。
// @match        https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksJxjhBs.do*
// @match        https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksXkbBs.do*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// @noframes
// @license      MIT
// ==/UserScript==
/*! Preact 10.29.8 (MIT)
Source: https://github.com/preactjs/preact/tree/10.29.8
The MIT License (MIT)

Copyright (c) 2015-present Jason Miller

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
const __WORKER_SOURCE__ = '(' + function runPlannerWorker() {
"use strict";
(() => {
  // src/model.ts
  var PERIODS = [
    ["08:00", "09:35", 95],
    ["09:50", "12:15", 145],
    ["13:30", "15:05", 95],
    ["15:20", "16:55", 95],
    ["17:05", "18:40", 95],
    ["19:20", "21:45", 145]
  ];

  // src/solver.ts
  function metrics(occupancy, termWeeks) {
    let early = 0;
    let variance = 0;
    for (let week = 0; week < termWeeks; week++) {
      const daily = new Array(7).fill(0);
      for (let day = 0; day < 7; day++) {
        for (let period = 0; period < 6; period++) {
          if (occupancy[day * 6 + period] & 1 << week) {
            daily[day] += PERIODS[period][2];
            if (period === 0) early++;
          }
        }
      }
      const average = daily.reduce((a, b) => a + b, 0) / 7;
      variance += daily.reduce((sum, minutes) => sum + ((minutes - average) / 60) ** 2, 0) / 7;
    }
    return { early, variance: variance / termWeeks };
  }
  function solve(input, emit) {
    const occupied = new Array(42).fill(0);
    let count = 0;
    let visited = 0;
    let batch = [];
    const add = (s) => s.occupancy.forEach((mask, i) => {
      occupied[i] |= mask;
    });
    const selected = [];
    let conflictPairs = 0;
    const pairCount = (s) => selected.filter((other) => s.occupancy.some((mask, i) => (mask & other.occupancy[i]) !== 0)).length;
    for (const fixed of input.fixed) {
      conflictPairs += pairCount(fixed);
      selected.push(fixed);
      add(fixed);
    }
    const order = input.groups.map((options, index) => ({ options, index })).sort((a, b) => a.options.length - b.options.length);
    const choices = new Array(input.groups.length);
    function search(depth) {
      if (depth === order.length) {
        batch.push({ choices: [...choices], conflictPairs, ...metrics(occupied, input.weeks) });
        count++;
        if (batch.length === 512) {
          emit({ type: "solutions", solutions: batch });
          batch = [];
        }
        return;
      }
      const group = order[depth];
      for (let i = 0; i < group.options.length; i++) {
        visited++;
        if (visited % 8192 === 0) emit({ type: "progress", visited, found: count });
        const section = group.options[i];
        const addedPairs = pairCount(section);
        conflictPairs += addedPairs;
        selected.push(section);
        const previous = occupied.slice();
        add(section);
        choices[group.index] = i;
        search(depth + 1);
        selected.pop();
        conflictPairs -= addedPairs;
        for (let slot = 0; slot < 42; slot++) occupied[slot] = previous[slot];
      }
    }
    search(0);
    if (batch.length) emit({ type: "solutions", solutions: batch });
    emit({ type: "done", count, visited });
  }

  // src/worker.ts
  var worker = self;
  worker.onmessage = (event) => {
    try {
      solve(event.data, (message) => worker.postMessage(message));
    } catch (error) {
      worker.postMessage({ type: "error", message: error instanceof Error ? error.message : "计算中断，请减少候选班次后重试" });
    }
  };
})();

}.toString() + ')();';
"use strict";
(() => {
  // node_modules/preact/src/constants.js
  var MODE_HYDRATE = 1 << 5;
  var MODE_SUSPENDED = 1 << 7;
  var INSERT_VNODE = 1 << 2;
  var MATCHED = 1 << 1;
  var RESET_MODE = ~(MODE_HYDRATE | MODE_SUSPENDED);
  var SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  var XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
  var MATH_NAMESPACE = "http://www.w3.org/1998/Math/MathML";
  var NULL = null;
  var UNDEFINED = void 0;
  var EMPTY_OBJ = (
    /** @type {any} */
    {}
  );
  var EMPTY_ARR = [];
  var IS_NON_DIMENSIONAL = /acit|ex(?:s|g|n|p|$)|rph|grid|ows|mnc|ntw|ine[ch]|zoo|^ord|itera/i;

  // node_modules/preact/src/util.js
  var isArray = Array.isArray;
  function assign(obj, props) {
    for (let i in props) obj[i] = props[i];
    return (
      /** @type {O & P} */
      obj
    );
  }
  function removeNode(node) {
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }
  var slice = EMPTY_ARR.slice;

  // node_modules/preact/src/diff/catch-error.js
  function _catchError(error, vnode, oldVNode, errorInfo) {
    let component, ctor, handled;
    for (; vnode = vnode._parent; ) {
      if ((component = vnode._component) && !component._processingException) {
        try {
          ctor = component.constructor;
          if (ctor && ctor.getDerivedStateFromError != NULL) {
            component.setState(ctor.getDerivedStateFromError(error));
            handled = component._dirty;
          }
          if (component.componentDidCatch != NULL) {
            component.componentDidCatch(error, errorInfo || {});
            handled = component._dirty;
          }
          if (handled) {
            return component._pendingError = component;
          }
        } catch (e) {
          error = e;
        }
      }
    }
    throw error;
  }

  // node_modules/preact/src/options.js
  var options = {
    _catchError
  };
  var options_default = options;

  // node_modules/preact/src/create-element.js
  var vnodeId = 0;
  function createElement(type, props, children) {
    let normalizedProps = {}, key, ref, i;
    for (i in props) {
      if (i == "key") key = props[i];
      else if (i == "ref") ref = props[i];
      else normalizedProps[i] = props[i];
    }
    if (arguments.length > 2) {
      normalizedProps.children = arguments.length > 3 ? slice.call(arguments, 2) : children;
    }
    if (typeof type == "function" && type.defaultProps != NULL) {
      for (i in type.defaultProps) {
        if (normalizedProps[i] === UNDEFINED) {
          normalizedProps[i] = type.defaultProps[i];
        }
      }
    }
    return createVNode(type, normalizedProps, key, ref, NULL);
  }
  function createVNode(type, props, key, ref, original) {
    const vnode = {
      type,
      props,
      key,
      ref,
      _children: NULL,
      _parent: NULL,
      _depth: 0,
      _dom: NULL,
      _component: NULL,
      constructor: UNDEFINED,
      _original: original == NULL ? ++vnodeId : original,
      _index: -1,
      _flags: 0
    };
    if (original == NULL && options_default.vnode != NULL) options_default.vnode(vnode);
    return vnode;
  }
  function Fragment(props) {
    return props.children;
  }

  // node_modules/preact/src/component.js
  function BaseComponent(props, context) {
    this.props = props;
    this.context = context;
  }
  BaseComponent.prototype.setState = function(update, callback) {
    let s;
    if (this._nextState != NULL && this._nextState != this.state) {
      s = this._nextState;
    } else {
      s = this._nextState = assign({}, this.state);
    }
    if (typeof update == "function") {
      update = update(assign({}, s), this.props);
    }
    if (update) {
      assign(s, update);
    }
    if (update == NULL) return;
    if (this._vnode) {
      if (callback) {
        this._stateCallbacks.push(callback);
      }
      enqueueRender(this);
    }
  };
  BaseComponent.prototype.forceUpdate = function(callback) {
    if (this._vnode) {
      this._force = true;
      if (callback) this._renderCallbacks.push(callback);
      enqueueRender(this);
    }
  };
  BaseComponent.prototype.render = Fragment;
  function getDomSibling(vnode, childIndex) {
    if (childIndex == NULL) {
      return vnode._parent ? getDomSibling(vnode._parent, vnode._index + 1) : NULL;
    }
    let sibling;
    for (; childIndex < vnode._children.length; childIndex++) {
      sibling = vnode._children[childIndex];
      if (sibling != NULL && sibling._dom != NULL) {
        return sibling._dom;
      }
    }
    return typeof vnode.type == "function" ? getDomSibling(vnode) : NULL;
  }
  function renderComponent(component) {
    if (component._parentDom && component._dirty) {
      let oldVNode = component._vnode, oldDom = oldVNode._dom, commitQueue = [], refQueue = [], newVNode = assign({}, oldVNode);
      newVNode._original = oldVNode._original + 1;
      if (options_default.vnode) options_default.vnode(newVNode);
      diff(
        component._parentDom,
        newVNode,
        oldVNode,
        component._globalContext,
        component._parentDom.namespaceURI,
        oldVNode._flags & MODE_HYDRATE ? [oldDom] : NULL,
        commitQueue,
        oldDom == NULL ? getDomSibling(oldVNode) : oldDom,
        !!(oldVNode._flags & MODE_HYDRATE),
        refQueue
      );
      newVNode._original = oldVNode._original;
      newVNode._parent._children[newVNode._index] = newVNode;
      commitRoot(commitQueue, newVNode, refQueue);
      oldVNode._dom = oldVNode._parent = null;
      if (newVNode._dom != oldDom) {
        updateParentDomPointers(newVNode);
      }
    }
  }
  function updateParentDomPointers(vnode) {
    if ((vnode = vnode._parent) != NULL && vnode._component != NULL) {
      vnode._dom = vnode._component.base = NULL;
      vnode._children.some((child) => {
        if (child != NULL && child._dom != NULL) {
          return vnode._dom = vnode._component.base = child._dom;
        }
      });
      return updateParentDomPointers(vnode);
    }
  }
  var rerenderQueue = [];
  var prevDebounce;
  var defer = typeof Promise == "function" ? Promise.prototype.then.bind(Promise.resolve()) : setTimeout;
  function enqueueRender(c) {
    if (!c._dirty && (c._dirty = true) && rerenderQueue.push(c) && !process._rerenderCount++ || prevDebounce != options_default.debounceRendering) {
      prevDebounce = options_default.debounceRendering;
      (prevDebounce || defer)(process);
    }
  }
  var depthSort = (a, b) => a._vnode._depth - b._vnode._depth;
  function process() {
    try {
      let c, l = 1;
      while (rerenderQueue.length) {
        if (rerenderQueue.length > l) {
          rerenderQueue.sort(depthSort);
        }
        c = rerenderQueue.shift();
        l = rerenderQueue.length;
        renderComponent(c);
      }
    } finally {
      rerenderQueue.length = process._rerenderCount = 0;
    }
  }
  process._rerenderCount = 0;

  // node_modules/preact/src/diff/children.js
  function diffChildren(parentDom, renderResult, newParentVNode, oldParentVNode, globalContext, namespace, excessDomChildren, commitQueue, oldDom, isHydrating, refQueue) {
    let i, oldVNode, childVNode, newDom, firstChildDom;
    let oldChildren = oldParentVNode && oldParentVNode._children || EMPTY_ARR;
    let newChildrenLength = renderResult.length;
    oldDom = constructNewChildrenArray(
      newParentVNode,
      renderResult,
      oldChildren,
      oldDom,
      newChildrenLength
    );
    for (i = 0; i < newChildrenLength; i++) {
      childVNode = newParentVNode._children[i];
      if (childVNode == NULL) continue;
      oldVNode = childVNode._index != -1 && oldChildren[childVNode._index] || EMPTY_OBJ;
      childVNode._index = i;
      let result = diff(
        parentDom,
        childVNode,
        oldVNode,
        globalContext,
        namespace,
        excessDomChildren,
        commitQueue,
        oldDom,
        isHydrating,
        refQueue
      );
      newDom = childVNode._dom;
      if (childVNode.ref && oldVNode.ref != childVNode.ref) {
        if (oldVNode.ref) {
          applyRef(oldVNode.ref, NULL, childVNode);
        }
        refQueue.push(
          childVNode.ref,
          childVNode._component || newDom,
          childVNode
        );
      }
      if (firstChildDom == NULL && newDom != NULL) {
        firstChildDom = newDom;
      }
      if (childVNode._flags & INSERT_VNODE) {
        oldDom = insert(childVNode, oldDom, parentDom);
        if (oldVNode._dom) {
          oldVNode._dom = NULL;
        }
      } else if (typeof childVNode.type == "function" && result !== UNDEFINED) {
        oldDom = result;
      } else if (newDom) {
        oldDom = newDom.nextSibling;
      }
      childVNode._flags &= ~(INSERT_VNODE | MATCHED);
    }
    newParentVNode._dom = firstChildDom;
    return oldDom;
  }
  function constructNewChildrenArray(newParentVNode, renderResult, oldChildren, oldDom, newChildrenLength) {
    let i;
    let childVNode;
    let oldVNode;
    let oldChildrenLength = oldChildren.length, remainingOldChildren = oldChildrenLength;
    let skew = 0;
    newParentVNode._children = new Array(newChildrenLength);
    for (i = 0; i < newChildrenLength; i++) {
      childVNode = renderResult[i];
      if (childVNode == NULL || typeof childVNode == "boolean" || typeof childVNode == "function") {
        newParentVNode._children[i] = NULL;
        continue;
      } else if (typeof childVNode == "string" || typeof childVNode == "number" || // eslint-disable-next-line valid-typeof
      typeof childVNode == "bigint" || childVNode.constructor == String) {
        childVNode = newParentVNode._children[i] = createVNode(
          NULL,
          childVNode,
          NULL,
          NULL,
          NULL
        );
      } else if (isArray(childVNode)) {
        childVNode = newParentVNode._children[i] = createVNode(
          Fragment,
          { children: childVNode },
          NULL,
          NULL,
          NULL
        );
      } else if (childVNode.constructor === UNDEFINED && childVNode._depth > 0) {
        childVNode = newParentVNode._children[i] = createVNode(
          childVNode.type,
          childVNode.props,
          childVNode.key,
          childVNode.ref ? childVNode.ref : NULL,
          childVNode._original
        );
      } else {
        newParentVNode._children[i] = childVNode;
      }
      const skewedIndex = i + skew;
      childVNode._parent = newParentVNode;
      childVNode._depth = newParentVNode._depth + 1;
      const matchingIndex = childVNode._index = findMatchingIndex(
        childVNode,
        oldChildren,
        skewedIndex,
        remainingOldChildren
      );
      oldVNode = NULL;
      if (matchingIndex != -1) {
        oldVNode = oldChildren[matchingIndex];
        remainingOldChildren--;
        if (oldVNode) {
          oldVNode._flags |= MATCHED;
        }
      }
      const isMounting = oldVNode == NULL || oldVNode._original == NULL;
      if (isMounting) {
        if (matchingIndex == -1) {
          if (newChildrenLength > oldChildrenLength) {
            skew--;
          } else if (newChildrenLength < oldChildrenLength) {
            skew++;
          }
        }
        if (typeof childVNode.type != "function") {
          childVNode._flags |= INSERT_VNODE;
        }
      } else if (matchingIndex != skewedIndex) {
        if (matchingIndex == skewedIndex - 1) {
          skew--;
        } else if (matchingIndex == skewedIndex + 1) {
          skew++;
        } else {
          if (matchingIndex > skewedIndex) {
            skew--;
          } else {
            skew++;
          }
          childVNode._flags |= INSERT_VNODE;
        }
      }
    }
    if (remainingOldChildren) {
      for (i = 0; i < oldChildrenLength; i++) {
        oldVNode = oldChildren[i];
        if (oldVNode != NULL && (oldVNode._flags & MATCHED) == 0) {
          if (oldVNode._dom == oldDom) {
            oldDom = getDomSibling(oldVNode);
          }
          unmount(oldVNode, oldVNode);
        }
      }
    }
    return oldDom;
  }
  function insert(parentVNode, oldDom, parentDom) {
    if (typeof parentVNode.type == "function") {
      let children = parentVNode._children;
      for (let i = 0; children && i < children.length; i++) {
        if (children[i]) {
          children[i]._parent = parentVNode;
          oldDom = insert(children[i], oldDom, parentDom);
        }
      }
      return oldDom;
    } else if (parentVNode._dom != oldDom) {
      if (oldDom && parentVNode.type && !oldDom.parentNode) {
        oldDom = getDomSibling(parentVNode);
      }
      oldDom = parentDom.insertBefore(parentVNode._dom, oldDom || NULL);
    }
    do {
      oldDom = oldDom && oldDom.nextSibling;
    } while (oldDom != NULL && oldDom.nodeType == 8);
    return oldDom;
  }
  function findMatchingIndex(childVNode, oldChildren, skewedIndex, remainingOldChildren) {
    const key = childVNode.key;
    const type = childVNode.type;
    let oldVNode = oldChildren[skewedIndex];
    const matched = oldVNode != NULL && (oldVNode._flags & MATCHED) == 0;
    let shouldSearch = (
      // (typeof type != 'function' || type === Fragment || key) &&
      remainingOldChildren > (matched ? 1 : 0)
    );
    if (oldVNode === NULL && key == null || matched && key == oldVNode.key && type == oldVNode.type) {
      return skewedIndex;
    } else if (shouldSearch) {
      let x = skewedIndex - 1;
      let y = skewedIndex + 1;
      while (x >= 0 || y < oldChildren.length) {
        const childIndex = x >= 0 ? x-- : y++;
        oldVNode = oldChildren[childIndex];
        if (oldVNode != NULL && (oldVNode._flags & MATCHED) == 0 && key == oldVNode.key && type == oldVNode.type) {
          return childIndex;
        }
      }
    }
    return -1;
  }

  // node_modules/preact/src/diff/props.js
  var _id = Math.random().toString(8);
  var EVENT_DISPATCHED = "__d" + _id;
  var EVENT_ATTACHED = "__a" + _id;
  function setStyle(style, key, value) {
    if (key[0] == "-") {
      style.setProperty(key, value == NULL ? "" : value);
    } else if (value == NULL) {
      style[key] = "";
    } else if (typeof value != "number" || IS_NON_DIMENSIONAL.test(key)) {
      style[key] = value;
    } else {
      style[key] = value + "px";
    }
  }
  var CAPTURE_REGEX = /(PointerCapture)$|Capture$/i;
  var eventClock = 0;
  function setProperty(dom, name, value, oldValue, namespace) {
    let useCapture;
    o: if (name == "style") {
      if (typeof value == "string") {
        dom.style.cssText = value;
      } else {
        if (typeof oldValue == "string") {
          dom.style.cssText = oldValue = "";
        }
        if (oldValue) {
          for (name in oldValue) {
            if (!(value && name in value)) {
              setStyle(dom.style, name, "");
            }
          }
        }
        if (value) {
          for (name in value) {
            if (!oldValue || value[name] != oldValue[name]) {
              setStyle(dom.style, name, value[name]);
            }
          }
        }
      }
    } else if (name[0] == "o" && name[1] == "n") {
      useCapture = name != (name = name.replace(CAPTURE_REGEX, "$1"));
      const lowerCaseName = name.toLowerCase();
      if (lowerCaseName in dom || name == "onFocusOut" || name == "onFocusIn")
        name = lowerCaseName.slice(2);
      else name = name.slice(2);
      if (!dom._listeners) dom._listeners = {};
      dom._listeners[name + useCapture] = value;
      if (value) {
        if (!oldValue) {
          value[EVENT_ATTACHED] = eventClock;
          dom.addEventListener(
            name,
            useCapture ? eventProxyCapture : eventProxy,
            useCapture
          );
        } else {
          value[EVENT_ATTACHED] = oldValue[EVENT_ATTACHED];
        }
      } else {
        dom.removeEventListener(
          name,
          useCapture ? eventProxyCapture : eventProxy,
          useCapture
        );
      }
    } else {
      if (namespace == SVG_NAMESPACE) {
        name = name.replace(/xlink(H|:h)/, "h").replace(/sName$/, "s");
      } else if (name != "width" && name != "height" && name != "href" && name != "list" && name != "form" && // Default value in browsers is `-1` and an empty string is
      // cast to `0` instead
      name != "tabIndex" && name != "download" && name != "rowSpan" && name != "colSpan" && name != "role" && name != "popover" && name in dom) {
        try {
          dom[name] = value == NULL ? "" : value;
          break o;
        } catch (e) {
        }
      }
      if (typeof value == "function") {
      } else if (value != NULL && (value !== false || name[4] == "-")) {
        dom.setAttribute(name, name == "popover" && value == true ? "" : value);
      } else {
        dom.removeAttribute(name);
      }
    }
  }
  function createEventProxy(useCapture) {
    return function(e) {
      if (this._listeners) {
        const eventHandler = this._listeners[e.type + useCapture];
        if (e[EVENT_DISPATCHED] == NULL) {
          e[EVENT_DISPATCHED] = eventClock++;
        } else if (e[EVENT_DISPATCHED] < eventHandler[EVENT_ATTACHED]) {
          return;
        }
        return eventHandler(options_default.event ? options_default.event(e) : e);
      }
    };
  }
  var eventProxy = createEventProxy(false);
  var eventProxyCapture = createEventProxy(true);

  // node_modules/preact/src/diff/index.js
  function diff(parentDom, newVNode, oldVNode, globalContext, namespace, excessDomChildren, commitQueue, oldDom, isHydrating, refQueue) {
    let tmp, newType = newVNode.type;
    if (newVNode.constructor !== UNDEFINED) return NULL;
    if (oldVNode._flags & MODE_SUSPENDED) {
      isHydrating = !!(oldVNode._flags & MODE_HYDRATE);
      oldDom = newVNode._dom = oldVNode._dom;
      excessDomChildren = [oldDom];
    }
    if (tmp = options_default._diff) tmp(newVNode);
    outer: if (typeof newType == "function") {
      let oldCommitQueueLength = commitQueue.length;
      try {
        let c, isNew, oldProps, oldState, snapshot, clearProcessingException;
        let newProps = newVNode.props;
        const isClassComponent = newType.prototype && newType.prototype.render;
        tmp = newType.contextType;
        let provider = tmp && globalContext[tmp._id];
        let componentContext = tmp ? provider ? provider.props.value : tmp._defaultValue : globalContext;
        if (oldVNode._component) {
          c = newVNode._component = oldVNode._component;
          clearProcessingException = c._processingException = c._pendingError;
        } else {
          if (isClassComponent) {
            newVNode._component = c = new newType(newProps, componentContext);
          } else {
            newVNode._component = c = new BaseComponent(
              newProps,
              componentContext
            );
            c.constructor = newType;
            c.render = doRender;
          }
          if (provider) provider.sub(c);
          if (!c.state) c.state = {};
          c._globalContext = globalContext;
          isNew = c._dirty = true;
          c._renderCallbacks = [];
          c._stateCallbacks = [];
        }
        if (isClassComponent && c._nextState == NULL) {
          c._nextState = c.state;
        }
        if (isClassComponent && newType.getDerivedStateFromProps != NULL) {
          if (c._nextState == c.state) {
            c._nextState = assign({}, c._nextState);
          }
          assign(
            c._nextState,
            newType.getDerivedStateFromProps(newProps, c._nextState)
          );
        }
        oldProps = c.props;
        oldState = c.state;
        c._vnode = newVNode;
        if (isNew) {
          if (isClassComponent && newType.getDerivedStateFromProps == NULL && c.componentWillMount != NULL) {
            c.componentWillMount();
          }
          if (isClassComponent && c.componentDidMount != NULL) {
            c._renderCallbacks.push(c.componentDidMount);
          }
        } else {
          if (isClassComponent && newType.getDerivedStateFromProps == NULL && newProps !== oldProps && c.componentWillReceiveProps != NULL) {
            c.componentWillReceiveProps(newProps, componentContext);
          }
          if (newVNode._original == oldVNode._original || !c._force && c.shouldComponentUpdate != NULL && c.shouldComponentUpdate(
            newProps,
            c._nextState,
            componentContext
          ) === false) {
            if (newVNode._original != oldVNode._original) {
              c.props = newProps;
              c.state = c._nextState;
              c._dirty = false;
            }
            newVNode._dom = oldVNode._dom;
            newVNode._children = oldVNode._children;
            newVNode._children.some((vnode) => {
              if (vnode) vnode._parent = newVNode;
            });
            EMPTY_ARR.push.apply(c._renderCallbacks, c._stateCallbacks);
            c._stateCallbacks = [];
            if (c._renderCallbacks.length) {
              commitQueue.push(c);
            }
            oldDom = getDomSibling(oldVNode);
            break outer;
          }
          if (c.componentWillUpdate != NULL) {
            c.componentWillUpdate(newProps, c._nextState, componentContext);
          }
          if (isClassComponent && c.componentDidUpdate != NULL) {
            c._renderCallbacks.push(() => {
              c.componentDidUpdate(oldProps, oldState, snapshot);
            });
          }
        }
        c.context = componentContext;
        c.props = newProps;
        c._parentDom = parentDom;
        c._force = false;
        let renderHook = options_default._render, count = 0;
        if (isClassComponent) {
          c.state = c._nextState;
          c._dirty = false;
          if (renderHook) renderHook(newVNode);
          tmp = c.render(c.props, c.state, c.context);
          EMPTY_ARR.push.apply(c._renderCallbacks, c._stateCallbacks);
          c._stateCallbacks = [];
        } else {
          do {
            c._dirty = false;
            if (renderHook) renderHook(newVNode);
            tmp = c.render(c.props, c.state, c.context);
            c.state = c._nextState;
          } while (c._dirty && ++count < 25);
        }
        c.state = c._nextState;
        if (c.getChildContext != NULL) {
          globalContext = assign(assign({}, globalContext), c.getChildContext());
        }
        if (isClassComponent && !isNew && c.getSnapshotBeforeUpdate != NULL) {
          snapshot = c.getSnapshotBeforeUpdate(oldProps, oldState);
        }
        let renderResult = tmp != NULL && tmp.type === Fragment && tmp.key == NULL ? cloneNode(tmp.props.children) : tmp;
        oldDom = diffChildren(
          parentDom,
          isArray(renderResult) ? renderResult : [renderResult],
          newVNode,
          oldVNode,
          globalContext,
          namespace,
          excessDomChildren,
          commitQueue,
          oldDom,
          isHydrating,
          refQueue
        );
        c.base = newVNode._dom;
        newVNode._flags &= RESET_MODE;
        if (c._renderCallbacks.length) {
          commitQueue.push(c);
        }
        if (clearProcessingException) {
          c._pendingError = c._processingException = NULL;
        }
      } catch (e) {
        commitQueue.length = oldCommitQueueLength;
        newVNode._original = NULL;
        if (isHydrating || excessDomChildren != NULL) {
          if (e.then) {
            newVNode._flags |= isHydrating ? MODE_HYDRATE | MODE_SUSPENDED : MODE_SUSPENDED;
            while (oldDom && oldDom.nodeType == 8 && oldDom.nextSibling) {
              oldDom = oldDom.nextSibling;
            }
            if (excessDomChildren != NULL) {
              excessDomChildren[excessDomChildren.indexOf(oldDom)] = NULL;
            }
            newVNode._dom = oldDom;
          } else if (excessDomChildren != NULL) {
            for (let i = excessDomChildren.length; i--; ) {
              removeNode(excessDomChildren[i]);
            }
          }
        } else {
          newVNode._dom = oldVNode._dom;
        }
        if (newVNode._children == NULL) {
          newVNode._children = oldVNode._children || [];
        }
        if (!e.then) markAsForce(newVNode);
        options_default._catchError(e, newVNode, oldVNode);
      }
    } else if (excessDomChildren == NULL && newVNode._original == oldVNode._original) {
      newVNode._children = oldVNode._children;
      newVNode._dom = oldVNode._dom;
    } else {
      oldDom = newVNode._dom = diffElementNodes(
        oldVNode._dom,
        newVNode,
        oldVNode,
        globalContext,
        namespace,
        excessDomChildren,
        commitQueue,
        isHydrating,
        refQueue
      );
    }
    if (tmp = options_default.diffed) tmp(newVNode);
    return newVNode._flags & MODE_SUSPENDED ? void 0 : oldDom;
  }
  function markAsForce(vnode) {
    if (vnode) {
      if (vnode._component) vnode._component._force = true;
      if (vnode._children) vnode._children.some(markAsForce);
    }
  }
  function commitRoot(commitQueue, root, refQueue) {
    for (let i = 0; i < refQueue.length; i++) {
      applyRef(refQueue[i], refQueue[++i], refQueue[++i]);
    }
    if (options_default._commit) options_default._commit(root, commitQueue);
    commitQueue.some((c) => {
      try {
        commitQueue = c._renderCallbacks;
        c._renderCallbacks = [];
        commitQueue.some((cb) => {
          cb.call(c);
        });
      } catch (e) {
        options_default._catchError(e, c._vnode);
      }
    });
  }
  function cloneNode(node) {
    if (typeof node != "object" || node == NULL || node._depth > 0) {
      return node;
    }
    if (isArray(node)) {
      return node.map(cloneNode);
    }
    if (node.constructor !== UNDEFINED) return null;
    return assign({}, node);
  }
  function diffElementNodes(dom, newVNode, oldVNode, globalContext, namespace, excessDomChildren, commitQueue, isHydrating, refQueue) {
    let oldProps = oldVNode.props || EMPTY_OBJ;
    let newProps = newVNode.props;
    let nodeType = (
      /** @type {string} */
      newVNode.type
    );
    let i;
    let newHtml;
    let oldHtml;
    let newChildren;
    let value;
    let inputValue;
    let checked;
    if (nodeType == "svg") namespace = SVG_NAMESPACE;
    else if (nodeType == "math") namespace = MATH_NAMESPACE;
    else if (!namespace) namespace = XHTML_NAMESPACE;
    if (excessDomChildren != NULL) {
      for (i = 0; i < excessDomChildren.length; i++) {
        value = excessDomChildren[i];
        if (value && "setAttribute" in value == !!nodeType && (nodeType ? value.localName == nodeType : value.nodeType == 3)) {
          dom = value;
          excessDomChildren[i] = NULL;
          break;
        }
      }
    }
    if (dom == NULL) {
      if (nodeType == NULL) {
        return document.createTextNode(newProps);
      }
      dom = document.createElementNS(
        namespace,
        nodeType,
        newProps.is && newProps
      );
      if (isHydrating) {
        if (options_default._hydrationMismatch)
          options_default._hydrationMismatch(newVNode, excessDomChildren);
        isHydrating = false;
      }
      excessDomChildren = NULL;
    }
    if (nodeType == NULL) {
      if (oldProps !== newProps && (!isHydrating || dom.data != newProps)) {
        dom.data = newProps;
      }
    } else {
      excessDomChildren = nodeType == "textarea" && newProps.defaultValue != NULL ? NULL : excessDomChildren && slice.call(dom.childNodes);
      if (!isHydrating && excessDomChildren != NULL) {
        oldProps = {};
        for (i = 0; i < dom.attributes.length; i++) {
          value = dom.attributes[i];
          oldProps[value.name] = value.value;
        }
      }
      for (i in oldProps) {
        value = oldProps[i];
        if (i == "dangerouslySetInnerHTML") {
          oldHtml = value;
        } else if (i != "children" && !(i in newProps) && !(i == "value" && "defaultValue" in newProps) && !(i == "checked" && "defaultChecked" in newProps)) {
          setProperty(dom, i, NULL, value, namespace);
        }
      }
      for (i in newProps) {
        value = newProps[i];
        if (i == "children") {
          newChildren = value;
        } else if (i == "dangerouslySetInnerHTML") {
          newHtml = value;
        } else if (i == "value") {
          inputValue = value;
        } else if (i == "checked") {
          checked = value;
        } else if ((!isHydrating || typeof value == "function") && oldProps[i] !== value) {
          setProperty(dom, i, value, oldProps[i], namespace);
        }
      }
      if (newHtml) {
        if (!isHydrating && (!oldHtml || newHtml.__html != oldHtml.__html && newHtml.__html != dom.innerHTML)) {
          dom.innerHTML = newHtml.__html;
        }
        newVNode._children = [];
      } else {
        if (oldHtml) dom.innerHTML = "";
        diffChildren(
          // @ts-expect-error
          newVNode.type == "template" ? dom.content : dom,
          isArray(newChildren) ? newChildren : [newChildren],
          newVNode,
          oldVNode,
          globalContext,
          nodeType == "foreignObject" ? XHTML_NAMESPACE : namespace,
          excessDomChildren,
          commitQueue,
          excessDomChildren ? excessDomChildren[0] : oldVNode._children && getDomSibling(oldVNode, 0),
          isHydrating,
          refQueue
        );
        if (excessDomChildren != NULL) {
          for (i = excessDomChildren.length; i--; ) {
            removeNode(excessDomChildren[i]);
          }
        }
      }
      if (!isHydrating || nodeType == "textarea") {
        i = "value";
        if (nodeType == "progress" && inputValue == NULL) {
          dom.removeAttribute("value");
        } else if (inputValue != UNDEFINED && // #2756 For the <progress>-element the initial value is 0,
        // despite the attribute not being present. When the attribute
        // is missing the progress bar is treated as indeterminate.
        // To fix that we'll always update it when it is 0 for progress elements
        (inputValue !== dom[i] || nodeType == "progress" && !inputValue || // This is only for IE 11 to fix <select> value not being updated.
        // To avoid a stale select value we need to set the option.value
        // again, which triggers IE11 to re-evaluate the select value
        nodeType == "option" && inputValue != oldProps[i])) {
          setProperty(dom, i, inputValue, oldProps[i], namespace);
        }
        i = "checked";
        if (checked != UNDEFINED && checked != dom[i]) {
          setProperty(dom, i, checked, oldProps[i], namespace);
        }
      }
    }
    return dom;
  }
  function applyRef(ref, value, vnode) {
    try {
      if (typeof ref == "function") {
        let hasRefUnmount = typeof ref._unmount == "function";
        if (hasRefUnmount) {
          ref._unmount();
        }
        if (!hasRefUnmount || value != NULL) {
          ref._unmount = ref(value);
        }
      } else ref.current = value;
    } catch (e) {
      options_default._catchError(e, vnode);
    }
  }
  function unmount(vnode, parentVNode, skipRemove) {
    let r;
    if (options_default.unmount) options_default.unmount(vnode);
    if (r = vnode.ref) {
      if (!r.current || r.current == vnode._dom) {
        applyRef(r, NULL, parentVNode);
      }
    }
    if ((r = vnode._component) != NULL) {
      if (r.componentWillUnmount) {
        try {
          r.componentWillUnmount();
        } catch (e) {
          options_default._catchError(e, parentVNode);
        }
      }
      r.base = r._parentDom = r._globalContext = NULL;
    }
    if (r = vnode._children) {
      for (let i = 0; i < r.length; i++) {
        if (r[i]) {
          unmount(
            r[i],
            parentVNode,
            skipRemove || typeof vnode.type != "function"
          );
        }
      }
    }
    if (!skipRemove) {
      removeNode(vnode._dom);
    }
    vnode._component = vnode._parent = vnode._dom = UNDEFINED;
  }
  function doRender(props, state, context) {
    return this.constructor(props, context);
  }

  // node_modules/preact/src/render.js
  function render(vnode, parentDom, replaceNode) {
    if (parentDom == document) {
      parentDom = document.documentElement;
    }
    if (options_default._root) options_default._root(vnode, parentDom);
    let isHydrating = typeof replaceNode == "function";
    let oldVNode = isHydrating ? NULL : replaceNode && replaceNode._children || parentDom._children;
    vnode = (!isHydrating && replaceNode || parentDom)._children = createElement(Fragment, NULL, [vnode]);
    let commitQueue = [], refQueue = [];
    diff(
      parentDom,
      // Determine the new vnode tree and store it on the DOM element on
      // our custom `_children` property.
      vnode,
      oldVNode || EMPTY_OBJ,
      EMPTY_OBJ,
      parentDom.namespaceURI,
      !isHydrating && replaceNode ? [replaceNode] : oldVNode ? NULL : parentDom.firstChild ? slice.call(parentDom.childNodes) : NULL,
      commitQueue,
      !isHydrating && replaceNode ? replaceNode : oldVNode ? oldVNode._dom : parentDom.firstChild,
      isHydrating,
      refQueue
    );
    commitRoot(commitQueue, vnode, refQueue);
    vnode.props.children = NULL;
  }

  // src/model.ts
  var PERIODS = [
    ["08:00", "09:35", 95],
    ["09:50", "12:15", 145],
    ["13:30", "15:05", 95],
    ["15:20", "16:55", 95],
    ["17:05", "18:40", 95],
    ["19:20", "21:45", 145]
  ];
  var DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  var sectionKey = (s) => `${s.code}:${s.seq}`;
  var sectionLabel = (s) => `${s.name} · ${s.teacher || "教师待定"} · ${s.seq} 班`;
  var semesterLabel = (s) => {
    const [start, end, term] = s.split("-");
    return `${start}—${end} 学年${{ "1": "秋", "2": "春", "3": "夏" }[term] || term}季`;
  };
  function emptyPlan() {
    return { version: 1, wishes: [], weeks: 16, preferences: { earlyFirst: true, distribution: "compact" } };
  }
  function catalogUrl(semester, code = "", seq = "", origin = location.origin) {
    const url = new URL("/xkBks.vxkBksJxjhBs.do", origin);
    url.searchParams.set("m", "kkxxSearch");
    url.searchParams.set("p_xnxq", semester);
    url.searchParams.set("page", "-1");
    for (const field of ["p_kcm", "p_zjjsxm", "p_kkdwnm", "p_kcflm", "p_skxq", "p_skjc", "p_xkwzsm", "p_rxklxm", "p_kctsm", "p_ssnj", "p_bkskyl_ig", "p_yjskyl_ig"]) url.searchParams.set(field, "");
    url.searchParams.set("p_kch", code);
    if (seq) url.hash = `thu-plan-section=${encodeURIComponent(seq)}`;
    return url.href;
  }
  function calendarUrl(semester, origin = location.origin) {
    const url = new URL("/xkBks.vxkBksXkbBs.do", origin);
    url.searchParams.set("m", "kbSearch");
    url.searchParams.set("p_xnxq", semester);
    url.hash = "thu-plan";
    return url.href;
  }

  // src/catalog.ts
  function cellText(cell) {
    if (!cell) return "";
    return (cell.getAttribute("title") || cell.querySelector("[title]")?.getAttribute("title") || cell.textContent || "").trim();
  }
  var tableRows = (table) => Array.from(table.querySelectorAll("tr")).filter((row) => row.closest("table") === table);
  var rowCells = (row) => Array.from(row.querySelectorAll(":scope > td, :scope > th"));
  function offeringTable(doc) {
    return Array.from(doc.querySelectorAll("table")).find((table) => {
      const row = tableRows(table)[0];
      const header = row ? rowCells(row) : [];
      return cellText(header[1]) === "课程号" && cellText(header[2]) === "课序号" && cellText(header[10]) === "上课时间";
    });
  }
  function offeringRows(table, semester, origin) {
    const offerings = [];
    for (const row of tableRows(table).slice(1)) {
      const c = rowCells(row);
      if (c.length < 19 || !/^\d+$/.test(cellText(c[1]))) continue;
      const code = cellText(c[1]);
      const seq = cellText(c[2]);
      const lab = c[15].querySelector("a[href]")?.getAttribute("href");
      offerings.push({ row, section: { semester, code, seq, name: cellText(c[3]), teacher: cellText(c[5]), credits: cellText(c[4]), rawTime: cellText(c[10]), notes: cellText(c[11]), secondary: cellText(c[14]) === "是", labUrl: lab ? new URL(lab, origin).href : "", url: catalogUrl(semester, code, seq, origin) } });
    }
    return offerings;
  }
  function readCatalog(doc, semester, origin) {
    const table = offeringTable(doc);
    if (!table) throw new Error("未读到开课信息表。请在选课系统重新登录后重试。");
    const sections = offeringRows(table, semester, origin).map((entry) => entry.section);
    const pages = Number(doc.body.textContent?.match(/共\s*(\d+)\s*页/)?.[1] || 1);
    const currentPage = Number(doc.body.textContent?.match(/第\s*(\d+)\s*页/)?.[1] || 1);
    const total = Number(doc.body.textContent?.match(/共\s*(\d+)\s*条/)?.[1] ?? sections.length);
    return { sections, pages, currentPage, total };
  }
  function readSelected(doc) {
    const table = Array.from(doc.querySelectorAll("table")).find((t) => {
      const row = tableRows(t)[0];
      const cells = row ? rowCells(row) : [];
      return cells && cellText(cells[2]) === "课程名" && cellText(cells[3]) === "课程号" && cellText(cells[4]) === "课序号";
    });
    if (!table) throw new Error("未读到学校课程列表。请打开“一级课表”确认登录状态，再刷新课程信息。");
    const header = rowCells(tableRows(table)[0]).map(cellText);
    const preferenceIndex = header.indexOf("选课志愿");
    const statusIndex = header.indexOf("选课状态");
    return tableRows(table).slice(1).map(rowCells).filter((c) => c.length >= 16 && /^\d+$/.test(cellText(c[3]))).map((c) => {
      const preference = preferenceIndex >= 0 ? cellText(c[preferenceIndex]) : "";
      const stateCell = statusIndex >= 0 ? c[statusIndex] : void 0;
      const rawStatus = cellText(stateCell) || stateCell?.querySelector("img[alt]")?.getAttribute("alt")?.trim() || "";
      const status = preferenceIndex >= 0 ? "preselected" : /候补|候选|Waiting\s*List|\bWL\b/i.test(rawStatus) ? "waitlisted" : /^(?:选中|已选中|中签|已中签|选课成功)$/.test(rawStatus) ? "confirmed" : "recorded";
      return { code: cellText(c[3]), seq: cellText(c[4]), registration: { status, label: preferenceIndex >= 0 ? "已预选" : rawStatus || "结果待核对", preference } };
    });
  }
  async function fetchDocument(url) {
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(3e4) });
    if (!response.ok) throw new Error(`查询失败（${response.status}）。请稍后点击刷新。`);
    const bytes = await response.arrayBuffer();
    const declared = response.headers.get("content-type") || "";
    const prefix = new TextDecoder("ascii").decode(bytes.slice(0, 2048));
    const charset = /utf-?8/i.test(declared + prefix) ? "utf-8" : "gb18030";
    return new DOMParser().parseFromString(new TextDecoder(charset).decode(bytes), "text/html");
  }
  var CourseSource = class {
    constructor(semester, origin = location.origin) {
      this.semester = semester;
      this.origin = origin;
    }
    cache = /* @__PURE__ */ new Map();
    clear() {
      this.cache.clear();
    }
    offerings(code) {
      const existing = this.cache.get(code);
      if (existing) return existing;
      const promise = this.loadOfferings(code).catch((error) => {
        this.cache.delete(code);
        throw error;
      });
      this.cache.set(code, promise);
      return promise;
    }
    async loadOfferings(code) {
      const url = new URL(catalogUrl(this.semester, code, "", this.origin));
      const first = readCatalog(await fetchDocument(url.href), this.semester, this.origin);
      const sections = first.sections;
      for (let page2 = 2; page2 <= first.pages; page2++) {
        url.searchParams.set("page", String(page2));
        const next = readCatalog(await fetchDocument(url.href), this.semester, this.origin);
        if (next.currentPage !== page2 || next.sections.some((s) => sections.some((known) => sectionKey(known) === sectionKey(s)))) throw new Error("开课信息分页未正确切换。请重新查询这门课后重试。");
        sections.push(...next.sections);
      }
      if (sections.some((s) => s.code !== code) || sections.length !== first.total) throw new Error("开课查询结果发生变化。请点击刷新，重新读取这门课。");
      return sections;
    }
    async enrolled() {
      const url = new URL("/xkBks.vxkBksXkbBs.do", this.origin);
      url.searchParams.set("p_xnxq", this.semester);
      const identities = readSelected(await fetchDocument(url.href));
      const sections = [];
      for (const identity of identities) {
        const options3 = await this.offerings(identity.code);
        const section = options3.find((s) => sectionKey(s) === sectionKey(identity));
        if (!section) throw new Error(`学校记录中的课程 ${identity.code}（${identity.seq} 班）未匹配到开课信息。请先核对该课程。`);
        sections.push({ ...section, registration: identity.registration });
      }
      return sections;
    }
  };

  // src/catalog-actions.ts
  function toggleWish(plan, section) {
    const wish = plan.wishes.find((w) => w.code === section.code);
    if (wish?.chosen.includes(section.seq)) {
      const chosen = wish.chosen.filter((seq) => seq !== section.seq);
      return { ...plan, wishes: chosen.length ? plan.wishes.map((w) => w.code === section.code ? { ...w, chosen } : w) : plan.wishes.filter((w) => w.code !== section.code) };
    }
    return { ...plan, wishes: wish ? plan.wishes.map((w) => w.code === section.code ? {
      ...w,
      sections: [...w.sections.filter((s) => s.seq !== section.seq), section],
      chosen: [...w.chosen, section.seq]
    } : w) : [...plan.wishes, { code: section.code, name: section.name, sections: [section], chosen: [section.seq] }] };
  }
  function mountCatalogActions(table, store, semester, url) {
    const doc = table.ownerDocument;
    const heading = doc.createElement("td");
    heading.textContent = "拟排课";
    tableRows(table)[0].append(heading);
    for (const { row, section } of offeringRows(table, semester, url.origin)) {
      const cell = doc.createElement("td");
      const button = doc.createElement("button");
      button.type = "button";
      button.style.cssText = 'font:13px/1.5 Arial,"Microsoft YaHei",sans-serif;padding:3px 8px;border:1px solid #a8afa9;border-radius:2px;color:#225b3b;cursor:pointer;white-space:nowrap';
      const update = () => {
        const chosen = !!store.get().wishes.find((w) => w.code === section.code)?.chosen.includes(section.seq);
        button.textContent = chosen ? "取消心愿" : "加入心愿";
        button.setAttribute("aria-pressed", String(chosen));
        button.title = chosen ? "取消当前教学班，保留其他已勾选的班次" : "将当前教学班加入心愿";
        button.style.background = chosen ? "#eaf2ed" : "#f7f7f7";
      };
      update();
      store.subscribe(update);
      button.addEventListener("click", () => store.update((plan) => toggleWish(plan, section)));
      cell.append(button);
      row.append(cell);
      if (url.hash === `#thu-plan-section=${encodeURIComponent(section.seq)}`) {
        row.style.outline = "2px solid #356947";
        row.scrollIntoView({ block: "center" });
      }
    }
  }

  // src/page.ts
  function readPageContext(doc, url) {
    const field = doc.querySelector('[name="p_xnxq"]');
    const semester = field?.value || url.searchParams.get("p_xnxq") || "";
    if (!/^\d{4}-\d{4}-[123]$/.test(semester)) return null;
    if (url.pathname.endsWith("/xkBks.vxkBksJxjhBs.do") && offeringTable(doc)) return { semester, mode: "catalog" };
    if (url.pathname.endsWith("/xkBks.vxkBksXkbBs.do") && doc.getElementById("a1_1")) return { semester, mode: "calendar" };
    return null;
  }

  // node_modules/preact/hooks/src/index.js
  var currentIndex;
  var currentComponent;
  var previousComponent;
  var currentHook = 0;
  var afterPaintEffects = [];
  var options2 = (
    /** @type {import('./internal').Options} */
    options_default
  );
  var oldBeforeDiff = options2._diff;
  var oldBeforeRender = options2._render;
  var oldAfterDiff = options2.diffed;
  var oldCommit = options2._commit;
  var oldBeforeUnmount = options2.unmount;
  var oldRoot = options2._root;
  var RAF_TIMEOUT = 35;
  var prevRaf;
  options2._diff = (vnode) => {
    currentComponent = null;
    if (oldBeforeDiff) oldBeforeDiff(vnode);
  };
  options2._root = (vnode, parentDom) => {
    if (vnode && parentDom._children && parentDom._children._mask) {
      vnode._mask = parentDom._children._mask;
    }
    if (oldRoot) oldRoot(vnode, parentDom);
  };
  options2._render = (vnode) => {
    if (oldBeforeRender) oldBeforeRender(vnode);
    currentComponent = vnode._component;
    currentIndex = 0;
    const hooks = currentComponent.__hooks;
    if (hooks) {
      if (previousComponent === currentComponent) {
        hooks._pendingEffects = [];
        currentComponent._renderCallbacks = [];
        hooks._list.some((hookItem) => {
          if (hookItem._nextValue) {
            hookItem._value = hookItem._nextValue;
          }
          hookItem._pendingArgs = hookItem._nextValue = void 0;
        });
      } else {
        hooks._pendingEffects.some(invokeCleanup);
        hooks._pendingEffects.some(invokeEffect);
        hooks._pendingEffects = [];
        currentIndex = 0;
      }
    }
    previousComponent = currentComponent;
  };
  options2.diffed = (vnode) => {
    if (oldAfterDiff) oldAfterDiff(vnode);
    const c = vnode._component;
    if (c && c.__hooks) {
      if (c.__hooks._pendingEffects.length) afterPaint(afterPaintEffects.push(c));
      c.__hooks._list.some((hookItem) => {
        if (hookItem._pendingArgs) {
          hookItem._args = hookItem._pendingArgs;
          hookItem._pendingArgs = void 0;
        }
      });
    }
    previousComponent = currentComponent = null;
  };
  options2._commit = (vnode, commitQueue) => {
    commitQueue.some((component) => {
      try {
        component._renderCallbacks.some(invokeCleanup);
        component._renderCallbacks = component._renderCallbacks.filter(
          (cb) => cb._value ? invokeEffect(cb) : true
        );
      } catch (e) {
        commitQueue.some((c) => {
          if (c._renderCallbacks) c._renderCallbacks = [];
        });
        commitQueue = [];
        options2._catchError(e, component._vnode);
      }
    });
    if (oldCommit) oldCommit(vnode, commitQueue);
  };
  options2.unmount = (vnode) => {
    if (oldBeforeUnmount) oldBeforeUnmount(vnode);
    const c = vnode._component;
    if (c && c.__hooks) {
      let hasErrored;
      c.__hooks._list.some((s) => {
        try {
          invokeCleanup(s);
        } catch (e) {
          hasErrored = e;
        }
      });
      c.__hooks = void 0;
      if (hasErrored) options2._catchError(hasErrored, c._vnode);
    }
  };
  function getHookState(index, type) {
    if (options2._hook) {
      options2._hook(currentComponent, index, currentHook || type);
    }
    currentHook = 0;
    const hooks = currentComponent.__hooks || (currentComponent.__hooks = {
      _list: [],
      _pendingEffects: []
    });
    if (index >= hooks._list.length) {
      hooks._list.push({});
    }
    return hooks._list[index];
  }
  function useState(initialState) {
    currentHook = 1;
    return useReducer(invokeOrReturn, initialState);
  }
  function useReducer(reducer, initialState, init) {
    const hookState = getHookState(currentIndex++, 2);
    hookState._reducer = reducer;
    if (!hookState._component) {
      hookState._value = [
        !init ? invokeOrReturn(void 0, initialState) : init(initialState),
        (action) => {
          const currentValue = hookState._nextValue ? hookState._nextValue[0] : hookState._value[0];
          const nextValue = hookState._reducer(currentValue, action);
          if (currentValue !== nextValue) {
            hookState._nextValue = [nextValue, hookState._value[1]];
            hookState._component.setState({});
          }
        }
      ];
      hookState._component = currentComponent;
      if (!currentComponent._hasScuFromHooks) {
        let updateHookState = function(p, s, c) {
          if (!hookState._component.__hooks) return true;
          let updatedHook = false;
          let shouldUpdate = hookState._component.props !== p;
          hookState._component.__hooks._list.some((hookItem) => {
            if (hookItem._nextValue) {
              updatedHook = true;
              const currentValue = hookItem._value[0];
              hookItem._value = hookItem._nextValue;
              hookItem._nextValue = void 0;
              if (currentValue !== hookItem._value[0]) shouldUpdate = true;
            }
          });
          if (prevScu) {
            const result = prevScu.call(this, p, s, c);
            return updatedHook ? result || shouldUpdate : result;
          }
          return !updatedHook || shouldUpdate;
        };
        currentComponent._hasScuFromHooks = true;
        let prevScu = currentComponent.shouldComponentUpdate;
        const prevCWU = currentComponent.componentWillUpdate;
        currentComponent.componentWillUpdate = function(p, s, c) {
          if (this._force) {
            let tmp = prevScu;
            prevScu = void 0;
            updateHookState(p, s, c);
            prevScu = tmp;
          }
          if (prevCWU) prevCWU.call(this, p, s, c);
        };
        currentComponent.shouldComponentUpdate = updateHookState;
      }
    }
    return hookState._nextValue || hookState._value;
  }
  function useEffect(callback, args) {
    const state = getHookState(currentIndex++, 3);
    if (!options2._skipEffects && argsChanged(state._args, args)) {
      state._value = callback;
      state._pendingArgs = args;
      currentComponent.__hooks._pendingEffects.push(state);
    }
  }
  function useRef(initialValue) {
    currentHook = 5;
    return useMemo(() => ({ current: initialValue }), []);
  }
  function useMemo(factory, args) {
    const state = getHookState(currentIndex++, 7);
    if (argsChanged(state._args, args)) {
      state._value = factory();
      state._args = args;
      state._factory = factory;
    }
    return state._value;
  }
  function flushAfterPaintEffects() {
    let component;
    while (component = afterPaintEffects.shift()) {
      const hooks = component.__hooks;
      if (!component._parentDom || !hooks) continue;
      try {
        hooks._pendingEffects.some(invokeCleanup);
        hooks._pendingEffects.some(invokeEffect);
        hooks._pendingEffects = [];
      } catch (e) {
        hooks._pendingEffects = [];
        options2._catchError(e, component._vnode);
      }
    }
  }
  var HAS_RAF = typeof requestAnimationFrame == "function";
  function afterNextFrame(callback) {
    const done = () => {
      clearTimeout(timeout);
      if (HAS_RAF) cancelAnimationFrame(raf);
      setTimeout(callback);
    };
    const timeout = setTimeout(done, RAF_TIMEOUT);
    let raf;
    if (HAS_RAF) {
      raf = requestAnimationFrame(done);
    }
  }
  function afterPaint(newQueueLength) {
    if (newQueueLength === 1 || prevRaf !== options2.requestAnimationFrame) {
      prevRaf = options2.requestAnimationFrame;
      (prevRaf || afterNextFrame)(flushAfterPaintEffects);
    }
  }
  function invokeCleanup(hook) {
    const comp = currentComponent;
    let cleanup = hook._cleanup;
    if (typeof cleanup == "function") {
      hook._cleanup = void 0;
      cleanup();
    }
    currentComponent = comp;
  }
  function invokeEffect(hook) {
    const comp = currentComponent;
    hook._cleanup = hook._value();
    currentComponent = comp;
  }
  function argsChanged(oldArgs, newArgs) {
    return !oldArgs || oldArgs.length !== newArgs.length || newArgs.some((arg, index) => arg !== oldArgs[index]);
  }
  function invokeOrReturn(arg, f) {
    return typeof f == "function" ? f(arg) : f;
  }

  // src/time.ts
  function weekNumbers(label, termWeeks) {
    let text = label.replace(/第|\s/g, "");
    const odd = text.includes("单");
    const even = text.includes("双");
    if (odd && even) return null;
    text = text.replace(/[单双]/g, "").replace(/周/g, "");
    if (text === "全" || !text) text = `1-${termWeeks}`;
    if (text === "前八" || text === "前8") text = "1-8";
    if (text === "后八" || text === "后8") text = "9-16";
    if (!/^\d+(?:-\d+)?(?:[,、]\d+(?:-\d+)?)*$/.test(text)) return null;
    const weeks = /* @__PURE__ */ new Set();
    for (const piece of text.split(/[,、]/)) {
      const [first, last = first] = piece.split("-").map(Number);
      if (first < 1 || last > 30 || last < first) return null;
      for (let week = first; week <= last; week++) {
        if ((!odd || week % 2 === 1) && (!even || week % 2 === 0)) weeks.add(week);
      }
    }
    return weeks.size ? [...weeks].sort((a, b) => a - b) : null;
  }
  function parseTime(raw, termWeeks = 16) {
    const text = raw.replace(/（/g, "(").replace(/）/g, ")").replace(/[－—–~～]/g, "-").replace(/\s/g, "");
    const meetings = [];
    const warnings = [];
    if (!text) return { meetings, warnings: ["开课信息尚未提供上课时间"] };
    const pattern = /([1-7])-([1-6])\(([^()]+)\)/g;
    const remainder = text.replace(pattern, (whole, day, period, label) => {
      const weeks = weekNumbers(label, termWeeks);
      if (!weeks) warnings.push(`请核对周次：${whole}`);
      else {
        meetings.push({ day: Number(day), period: Number(period), weeks, label });
        if (weeks.some((w) => w > termWeeks)) warnings.push(`时间包含第 ${Math.max(...weeks)} 周，请调整教学周数后重新计算`);
      }
      return "";
    }).replace(/[,，;；、]/g, "");
    if (remainder) warnings.push(`请核对未识别的时间：${remainder}`);
    return { meetings, warnings };
  }
  function prepare(section, termWeeks = 16) {
    const { meetings, warnings } = parseTime(section.rawTime, termWeeks);
    const occupancy = new Array(42).fill(0);
    for (const meeting of meetings) {
      const index = (meeting.day - 1) * 6 + meeting.period - 1;
      for (const week of meeting.weeks) occupancy[index] |= 1 << week - 1;
    }
    if (section.secondary) warnings.push("这门课涉及二级选课，请核对关联班次");
    if (section.labUrl) warnings.push("这门课有实验信息，请核对实验时间");
    return { ...section, meetings, occupancy, warnings };
  }
  function teachingWeeks(count) {
    const weeks = [];
    for (let week = 1; week <= count; week++) weeks.push(week);
    return weeks;
  }
  function overlap(a, b) {
    const collisions = [];
    for (let i = 0; i < 42; i++) {
      const mask = a.occupancy[i] & b.occupancy[i];
      if (!mask) continue;
      const weeks = teachingWeeks(30).filter((w) => mask & 1 << w - 1);
      collisions.push({ day: Math.floor(i / 6) + 1, period: i % 6 + 1, weeks });
    }
    return collisions;
  }
  function weeksLabel(weeks) {
    const ranges = [];
    for (let i = 0; i < weeks.length; i++) {
      const first = weeks[i];
      while (i + 1 < weeks.length && weeks[i + 1] === weeks[i] + 1) i++;
      ranges.push(first === weeks[i] ? `${first}` : `${first}–${weeks[i]}`);
    }
    return `第 ${ranges.join("、")} 周`;
  }
  function readableTime(raw, termWeeks = 16) {
    const parsed = parseTime(raw, termWeeks);
    if (parsed.warnings.length || !parsed.meetings.length) return raw || "时间待定";
    return parsed.meetings.map((m) => `${DAYS[m.day - 1]} ${PERIODS[m.period - 1][0]}–${PERIODS[m.period - 1][1]}（${m.label}）`).join("；");
  }

  // src/policy.ts
  var POLICY_SOURCES = {
    enrollment: "https://www.zlc.tsinghua.edu.cn/__local/B/AA/5F/7B0DFEBD614E6CF50716EF549D8_642315DF_1D6357.pdf#page=36",
    selfStudy: "https://www.tsinghua.edu.cn/info/1142/1108.htm",
    guide: "https://www.zlc.tsinghua.edu.cn/__local/A/73/B3/F9B581686E8C25718ACBB5E35FC_B356B109_2E450E.pdf#page=30",
    spring2027: "https://info.tsinghua.edu.cn/f/info/xxfb_fg/xnzx/template/detail?xxid=520a6678f4f4497db33a5c3f6ac0da9e"
  };
  function restrictionHint(section) {
    const title = section.name.replace(/\s/g, "");
    if (/^(?:体育|大学体育|重修体育|重补修体育)(?:$|[（(一二三四五六七八ⅠⅡⅢⅣⅤⅥ1-8])/.test(title)) return "体育课";
    if (/^(?:思想道德与法治|思想道德修养与法律基础|中国近现代史纲要|马克思主义基本原理(?:概论)?|毛泽东思想和中国特色社会主义理论体系概论|习近平新时代中国特色社会主义思想概论|形势与政策)(?:$|[（(])/.test(title)) return "思想政治理论课";
    if (/军事理论|军事技能|军事训练/.test(title)) return "军事理论与技能训练";
    if (/课程设计|综合论文训练/.test(title)) return "课程设计或综合论文训练";
    if (/实验(?:[（(][^）)]*[）)])?$/.test(title)) return "实验课";
    if (/实践|实习/.test(title)) return "实践类课程";
    return "";
  }
  function reviewConflicts(sections, termWeeks) {
    const conflicts = [];
    const notices = [];
    const involved = /* @__PURE__ */ new Set();
    for (let i = 0; i < sections.length; i++) for (let j = i + 1; j < sections.length; j++) {
      const left = sections[i], right = sections[j];
      const collisions = overlap(left, right);
      if (!collisions.length) continue;
      conflicts.push(...collisions.map((c) => ({ left, right, ...c })));
      involved.add(left);
      involved.add(right);
      const complete = [left, right].every((s) => !s.secondary && !s.labUrl && !parseTime(s.rawTime, termWeeks).warnings.length);
      const sameTime = left.occupancy.every((mask, slot) => mask === right.occupancy[slot]);
      if (sameTime) notices.push({
        text: `《${left.name}》与《${right.name}》的${complete ? "全部上课时段" : "全部已知时段"}重叠。请确认整门课程自修条件；不能仅依据“局部冲突”条款判断。`,
        source: POLICY_SOURCES.selfStudy
      });
      if (restrictionHint(left) && restrictionHint(right)) notices.push({
        text: `这两门课的名称均涉及自修限制：${sectionLabel(left)}、${sectionLabel(right)}。若课程类型确认属于限制范围，则不能通过自修其中一门解决冲突。`,
        source: POLICY_SOURCES.selfStudy
      });
    }
    for (const section of involved) {
      const hint = restrictionHint(section);
      if (hint) notices.push({
        text: `《${section.name}》按名称可能属于${hint}。该类型不在自修申请范围内，请核对课程类型，并确认能否自修另一门冲突课程。`,
        source: POLICY_SOURCES.selfStudy
      });
    }
    return { conflicts, notices };
  }

  // src/ui.tsx
  function EnrollmentStatus({ enrolled, section, loading = false }) {
    return /* @__PURE__ */ createElement("span", { class: `enrollment-status ${enrolled === null ? "unknown" : enrolled ? "enrolled" : "unselected"}` }, enrolled === null ? loading ? "读取中" : "待核对" : enrolled ? section?.registration?.label || "系统记录" : "仅心愿");
  }
  function teacherGroups(sections) {
    const groups = /* @__PURE__ */ new Map();
    for (const section of sections) {
      const teacher = section.teacher.trim() || "教师待定";
      const group = groups.get(teacher);
      if (group) group.push(section);
      else groups.set(teacher, [section]);
    }
    return [...groups];
  }
  function usePlan(store) {
    const [plan, setPlan] = useState(store.get());
    useEffect(() => store.subscribe(() => setPlan(store.get())), [store]);
    return plan;
  }
  function Timetable({ sections, fixed, hidden, week, conflicts, zoom, hideWeekends, onHide }) {
    const viewport = useRef(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [hovered, setHovered] = useState("");
    const [focused, setFocused] = useState("");
    const highlighted = hovered || focused;
    const days = hideWeekends ? DAYS.slice(0, 5) : DAYS;
    useEffect(() => {
      const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
      observer.observe(viewport.current);
      return () => observer.disconnect();
    }, []);
    const cellWidth = Math.max(0, (size.width * zoom / 100 - 55 * zoom / 100) / days.length);
    return /* @__PURE__ */ createElement("div", { class: "table-scroll", ref: viewport, onMouseLeave: () => setHovered("") }, /* @__PURE__ */ createElement("table", { class: "timetable", style: { width: size.width ? Math.floor(size.width * zoom / 100) : "100%", height: size.height ? Math.floor(size.height * zoom / 100) : "100%", "--schedule-zoom": zoom / 100, "--day-count": days.length }, "aria-label": week ? `第 ${week} 周拟排课表` : "全学期拟排课表" }, /* @__PURE__ */ createElement("thead", null, /* @__PURE__ */ createElement("tr", null, /* @__PURE__ */ createElement("th", { scope: "col" }, "时间"), days.map((day) => /* @__PURE__ */ createElement("th", { scope: "col", key: day }, day)))), /* @__PURE__ */ createElement("tbody", null, PERIODS.map((period, index) => /* @__PURE__ */ createElement("tr", { key: period[0] }, /* @__PURE__ */ createElement("th", { scope: "row" }, /* @__PURE__ */ createElement("b", null, index + 1), /* @__PURE__ */ createElement("span", null, period[0]), /* @__PURE__ */ createElement("span", null, period[1])), days.map((_, day) => {
      const clashes = conflicts.filter((c) => c.day === day + 1 && c.period === index + 1 && (!week || c.weeks.includes(week)));
      const entries = sections.filter((section) => !hidden.has(section.code)).flatMap((section) => section.meetings.filter((meeting) => meeting.day === day + 1 && meeting.period === index + 1 && (!week || meeting.weeks.includes(week))).map((meeting) => ({ section, meeting })));
      const stacked = entries.length > 1;
      const direction = day < days.length / 2 ? 1 : -1;
      const available = direction === 1 ? (days.length - day - 1) * cellWidth : day * cellWidth;
      const spread = stacked ? Math.min(cellWidth + 5, available / (entries.length - 1)) : 0;
      return /* @__PURE__ */ createElement("td", { key: day, class: `${clashes.length ? "clash-cell" : ""} ${stacked ? "has-stack" : ""}`, "aria-label": clashes.length ? "时间冲突" : void 0 }, !!clashes.length && /* @__PURE__ */ createElement("span", { class: "clash-marker", title: `该时段有课程冲突${clashes.some((c) => hidden.has(c.left.code) || hidden.has(c.right.code)) ? "，含隐藏课程" : ""}` }, "!"), /* @__PURE__ */ createElement("div", { class: `cell-events ${stacked ? "stacked" : ""}`, style: { "--stack-span": `${spread * Math.max(0, entries.length - 1)}px`, "--stack-left": direction === -1 ? `${-spread * (entries.length - 1)}px` : "0px" }, "aria-label": stacked ? `同一时间格有 ${entries.length} 门课程，移入或聚焦展开` : void 0 }, entries.map(({ section, meeting }, i) => {
        const recorded = fixed.has(sectionKey(section));
        const status = recorded ? section.registration?.label || "系统记录" : "仅心愿";
        return /* @__PURE__ */ createElement("div", { class: `course ${recorded ? "enrolled-course" : "draft-course"} ${highlighted && highlighted !== section.code ? "muted-course" : ""}`, key: `${sectionKey(section)}-${i}`, "data-course-code": section.code, style: { "--layer": Math.min(i, 2), "--order": i, "--fan-x": `${direction * i * spread}px` }, onMouseEnter: () => setHovered(section.code), onMouseLeave: () => setHovered(""), onFocusCapture: () => setFocused(section.code), onBlurCapture: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused("");
        } }, /* @__PURE__ */ createElement("a", { class: "course-link", href: section.url, target: "_blank", rel: "noopener", "aria-label": `${sectionLabel(section)} · ${status}`, title: `${sectionLabel(section)}
${DAYS[day]} ${period[0]}–${period[1]} · ${weeksLabel(meeting.weeks)}
${status}
点击查看开课信息` }, /* @__PURE__ */ createElement("strong", null, section.name), /* @__PURE__ */ createElement("span", null, section.teacher || "教师待定", " · ", section.seq, " 班"), !week && /* @__PURE__ */ createElement("small", null, weeksLabel(meeting.weeks))), /* @__PURE__ */ createElement("button", { class: "course-hide", "aria-label": `在课表中隐藏${section.name}`, title: "从课表隐藏，仍参与排课", onClick: () => {
          setHovered("");
          setFocused("");
          onHide(section.code);
        } }, "×"));
      }), stacked && /* @__PURE__ */ createElement("span", { class: "stack-count", "aria-hidden": "true" }, entries.length, " 门")));
    }))))));
  }
  function ConflictRules({ review, semester }) {
    if (!review.conflicts.length) return /* @__PURE__ */ createElement("p", { class: "clear-status" }, "已知时段无冲突");
    return /* @__PURE__ */ createElement("section", { class: "rule-panel", "aria-label": "冲突选课提醒" }, /* @__PURE__ */ createElement("h4", null, review.notices.length ? "有冲突 · 请核对自修条件" : "有冲突 · 需申请审批"), /* @__PURE__ */ createElement("p", null, "请在特殊原因补选期间提交申请，任课教师和开课院系两级审批通过后才能选入。此处保留拟排方案，审批结果需在学校系统确认。 ", /* @__PURE__ */ createElement("a", { href: POLICY_SOURCES.enrollment, target: "_blank", rel: "noopener" }, "选课管理办法第四条 ↗")), review.notices.map((notice, i) => /* @__PURE__ */ createElement("p", { class: "rule-notice", key: i }, notice.text, " ", /* @__PURE__ */ createElement("a", { href: notice.source, target: "_blank", rel: "noopener" }, "规则原文 ↗"))), /* @__PURE__ */ createElement("details", { open: true }, /* @__PURE__ */ createElement("summary", null, "查看冲突时段与规则依据"), /* @__PURE__ */ createElement("div", { class: "conflicts" }, review.conflicts.map((conflict, i) => /* @__PURE__ */ createElement("article", { class: "conflict", key: i }, /* @__PURE__ */ createElement("strong", null, /* @__PURE__ */ createElement("a", { href: conflict.left.url, target: "_blank", rel: "noopener" }, sectionLabel(conflict.left))), /* @__PURE__ */ createElement("span", null, "与 ", /* @__PURE__ */ createElement("a", { href: conflict.right.url, target: "_blank", rel: "noopener" }, sectionLabel(conflict.right))), /* @__PURE__ */ createElement("small", null, DAYS[conflict.day - 1], " ", PERIODS[conflict.period - 1][0], "–", PERIODS[conflict.period - 1][1], " · ", weeksLabel(conflict.weeks), "重叠")))), /* @__PURE__ */ createElement("ul", null, /* @__PURE__ */ createElement("li", null, "局部冲突可经任课教师同意后，自修其中一门的冲突部分。整门课程自修另有平均学分绩点 3.3 以上、教师同意和所在院系教学负责人批准等条件。"), /* @__PURE__ */ createElement("li", null, "思政、体育、实验、实践、军事理论与技能训练、课程设计、综合论文训练不在自修申请范围内。开课表没有完整的课程类型字段，请对照课程信息确认。", /* @__PURE__ */ createElement("a", { href: POLICY_SOURCES.selfStudy, target: "_blank", rel: "noopener" }, "学籍管理规定第十八条 ↗")), /* @__PURE__ */ createElement("li", null, "本科生及研究生体育课、苏世民书院课程、MBA 课程和部分网上不选课的课程，不开放网上补选申请。", /* @__PURE__ */ createElement("a", { href: POLICY_SOURCES.guide, target: "_blank", rel: "noopener" }, "本科生学习指南 5.9 ↗"))), semester === "2026-2027-2" && /* @__PURE__ */ createElement("p", null, "本学期特殊原因补选申请时间：2027 年 3 月 1 日 13:00 至 3 月 5 日 12:00。", /* @__PURE__ */ createElement("a", { href: POLICY_SOURCES.spring2027, target: "_blank", rel: "noopener" }, "Info 本学期通知 ↗")), /* @__PURE__ */ createElement("p", { class: "meta" }, "依据截至 2026-12-06 已核对的校方资料。已查资料未给出统一的冲突比例或门数上限，页面保留教师和院系审批要求。")));
  }
  function App({ semester, mode, store, source, showOriginal }) {
    const plan = usePlan(store);
    const wishesKey = JSON.stringify(plan.wishes);
    const [view, setView] = useState("plan");
    const [fixed, setFixed] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState({ found: 0, visited: 0 });
    const [result, setResult] = useState(null);
    const [index, setIndex] = useState(0);
    const [week, setWeek] = useState(0);
    const [zoom, setZoom] = useState(100);
    const reviewDialog = useRef(null);
    const workerRef = useRef(null);
    const stopWorker = () => {
      if (workerRef.current) {
        workerRef.current.worker.terminate();
        URL.revokeObjectURL(workerRef.current.url);
        workerRef.current = null;
      }
    };
    async function refresh() {
      stopWorker();
      setBusy(false);
      setResult(null);
      setLoading(true);
      setError("");
      setNotice("");
      setFixed(null);
      source.clear();
      try {
        const selected = await source.enrolled();
        const refreshed = /* @__PURE__ */ new Map();
        for (const wish of store.get().wishes) refreshed.set(wish.code, await source.offerings(wish.code));
        store.update((current2) => ({ ...current2, wishes: current2.wishes.map((w) => ({ ...w, sections: refreshed.get(w.code) || w.sections })) }));
        setFixed(selected);
        setNotice(`已读取 ${selected.length} 门系统课程记录，开课信息已更新。`);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "读取失败，请刷新重试。");
      } finally {
        setLoading(false);
      }
    }
    useEffect(() => {
      if (mode === "calendar") void refresh();
      return () => stopWorker();
    }, []);
    useEffect(() => {
      if (mode === "calendar") showOriginal(view === "official");
    }, [view]);
    useEffect(() => {
      stopWorker();
      setBusy(false);
      setResult(null);
      setIndex(0);
      setWeek(0);
    }, [wishesKey, plan.weeks]);
    const fixedCodes = new Set((fixed || []).map((s) => s.code));
    const listByCode = new Map(plan.wishes.map((wish) => [wish.code, wish]));
    for (const section of fixed || []) {
      if (!listByCode.has(section.code)) listByCode.set(section.code, { code: section.code, name: section.name, sections: [section], chosen: [section.seq] });
    }
    const listedWishes = [...listByCode.values()].sort((a, b) => Number(fixedCodes.has(b.code)) - Number(fixedCodes.has(a.code)));
    const activeWishes = plan.wishes.filter((w) => !fixedCodes.has(w.code));
    const missing = activeWishes.filter((w) => !w.sections.some((s) => w.chosen.includes(s.seq)));
    const stale = activeWishes.filter((w) => w.chosen.some((seq) => !w.sections.some((s) => s.seq === seq)));
    function generate() {
      if (!fixed || missing.length || stale.length || loading || busy) return;
      stopWorker();
      setError("");
      setNotice("");
      setIndex(0);
      setResult(null);
      setProgress({ found: 0, visited: 0 });
      const input = {
        groups: activeWishes.map((w) => w.sections.filter((s) => w.chosen.includes(s.seq)).map((s) => prepare(s, plan.weeks))),
        fixed: fixed.map((s) => prepare(s, plan.weeks)),
        weeks: plan.weeks
      };
      const solutions = [];
      try {
        const url = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: "text/javascript" }));
        const worker = new Worker(url);
        workerRef.current = { worker, url };
        setBusy(true);
        worker.onmessage = (event) => {
          const message = event.data;
          if (message.type === "solutions") solutions.push(...message.solutions);
          if (message.type === "progress") setProgress({ visited: message.visited, found: message.found });
          if (message.type === "done") {
            setResult({ ...input, solutions });
            setBusy(false);
            stopWorker();
          }
          if (message.type === "error") {
            setError(message.message);
            setBusy(false);
            stopWorker();
          }
        };
        worker.onerror = () => {
          setError("计算线程未能运行。请刷新页面后重试。");
          setBusy(false);
          stopWorker();
        };
        worker.postMessage(input);
      } catch (failure) {
        stopWorker();
        setBusy(false);
        setError(`无法开始计算：${failure instanceof Error ? failure.message : "请刷新页面后重试"}`);
      }
    }
    useEffect(() => {
      if (fixed && !loading && (plan.wishes.length || fixed.length)) generate();
    }, [fixed]);
    const sorted = useMemo(() => {
      if (!result) return [];
      const { earlyFirst, distribution } = plan.preferences;
      return [...result.solutions].sort((a, b) => {
        if (!!a.conflictPairs !== !!b.conflictPairs) return a.conflictPairs ? 1 : -1;
        if (earlyFirst && a.early !== b.early) return a.early - b.early;
        return distribution === "original" ? 0 : distribution === "compact" ? b.variance - a.variance : a.variance - b.variance;
      });
    }, [result, plan.preferences.earlyFirst, plan.preferences.distribution]);
    useEffect(() => setIndex(0), [plan.preferences.earlyFirst, plan.preferences.distribution]);
    const current = sorted[index];
    const sections = current && result ? [...result.fixed, ...current.choices.map((choice, group) => result.groups[group][choice])] : [];
    const hidden = new Set(plan.hiddenCourseCodes || []);
    const hiddenCount = sections.filter((s) => hidden.has(s.code)).length;
    const fixedKeys = new Set((result?.fixed || []).map(sectionKey));
    const recordedLabels = [...new Set((result?.fixed || []).map((s) => s.registration?.label || "系统记录"))];
    const weekendCount = new Set(sections.filter((s) => !hidden.has(s.code) && s.meetings.some((m) => m.day > 5 && (!week || m.weeks.includes(week)))).map((s) => s.code)).size;
    const setCourseVisible = (code, visible) => store.update((p) => ({
      ...p,
      hiddenCourseCodes: visible ? (p.hiddenCourseCodes || []).filter((c) => c !== code) : [.../* @__PURE__ */ new Set([...p.hiddenCourseCodes || [], code])]
    }));
    const review = reviewConflicts(sections, plan.weeks);
    const conflictFreeCount = result?.solutions.filter((s) => s.conflictPairs === 0).length ?? 0;
    const warnings = sections.flatMap((s) => s.warnings.map((w) => `${sectionLabel(s)}：${w}`));
    const updatePreferences = (change) => store.update((p) => ({ ...p, preferences: { ...p.preferences, ...change } }));
    return /* @__PURE__ */ createElement("section", { class: `planner ${mode} ${mode === "calendar" && view === "plan" ? "planning" : ""}`, "aria-label": "THUxk Draft" }, /* @__PURE__ */ createElement("header", { class: "toolbar" }, /* @__PURE__ */ createElement("h1", null, "THUxk ", /* @__PURE__ */ createElement("span", { class: "brand-draft" }, "Draft")), /* @__PURE__ */ createElement("span", { class: "semester" }, semesterLabel(semester)), /* @__PURE__ */ createElement("span", { class: "wish-total" }, "心愿：", plan.wishes.length, " 门"), false, /* @__PURE__ */ createElement("a", { class: "button ghost toolbar-action", href: mode === "catalog" ? calendarUrl(semester) : catalogUrl(semester), target: "_blank", rel: "noopener" }, mode === "catalog" ? "拟排课表" : "开课信息")), mode === "catalog" ? /* @__PURE__ */ createElement("p", { class: "catalog-note" }, "在课程行右侧加入或取消心愿，进入“拟排课表”比较各班次安排。") : /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("nav", { class: "tabs", "aria-label": "课表视图" }, /* @__PURE__ */ createElement("button", { class: view === "plan" ? "selected" : "", "aria-pressed": view === "plan", onClick: () => setView("plan") }, "拟排方案"), /* @__PURE__ */ createElement("button", { class: view === "official" ? "selected" : "", "aria-pressed": view === "official", onClick: () => setView("official") }, "学校原课表"), /* @__PURE__ */ createElement("span", null, "心愿按学期保存在本机")), view === "plan" && /* @__PURE__ */ createElement("main", { class: "workspace" }, /* @__PURE__ */ createElement("aside", { class: "sidebar" }, /* @__PURE__ */ createElement("div", { class: "section-title" }, /* @__PURE__ */ createElement("h2", null, "课程清单"), /* @__PURE__ */ createElement("span", { class: "count" }, listedWishes.length)), !listedWishes.length && /* @__PURE__ */ createElement("div", { class: "empty-wishes" }, /* @__PURE__ */ createElement("p", null, "从开课信息中加入想上的课程。"), /* @__PURE__ */ createElement("a", { class: "button primary", href: catalogUrl(semester), target: "_blank", rel: "noopener" }, "去选课程")), /* @__PURE__ */ createElement("div", { class: "wish-list" }, listedWishes.map((wish) => /* @__PURE__ */ createElement("article", { class: `wish ${hidden.has(wish.code) ? "hidden-wish" : ""}`, key: wish.code }, /* @__PURE__ */ createElement("details", { class: "course-group" }, /* @__PURE__ */ createElement("summary", null, /* @__PURE__ */ createElement("span", { class: "group-title" }, /* @__PURE__ */ createElement("strong", null, wish.name))), /* @__PURE__ */ createElement("div", { class: "wish-status" }, /* @__PURE__ */ createElement(EnrollmentStatus, { enrolled: fixed === null ? null : fixedCodes.has(wish.code), section: fixed?.find((s) => s.code === wish.code), loading }), hidden.has(wish.code) && /* @__PURE__ */ createElement("small", null, "课表已隐藏")), /* @__PURE__ */ createElement("div", { class: "wish-tools" }, /* @__PURE__ */ createElement("a", { href: catalogUrl(semester, wish.code), target: "_blank", rel: "noopener", "aria-label": `查看${wish.name}的开课信息` }, "开课信息"), /* @__PURE__ */ createElement("button", { class: "text-button visibility-toggle", "aria-label": `${hidden.has(wish.code) ? "显示" : "隐藏"}课表中的${wish.name}`, "aria-pressed": hidden.has(wish.code), onClick: () => setCourseVisible(wish.code, hidden.has(wish.code)) }, hidden.has(wish.code) ? "显示课程" : "隐藏课程"), plan.wishes.some((w) => w.code === wish.code) && /* @__PURE__ */ createElement("button", { class: "text-button", "aria-label": `移除心愿 ${wish.name}`, onClick: () => store.update((p) => ({ ...p, wishes: p.wishes.filter((w) => w.code !== wish.code) })) }, "移出心愿")), fixedCodes.has(wish.code) ? /* @__PURE__ */ createElement("div", { class: "registered-details" }, fixed?.filter((s) => s.code === wish.code).map((s) => /* @__PURE__ */ createElement("p", { class: "meta", key: sectionKey(s) }, /* @__PURE__ */ createElement("strong", null, s.teacher || "教师待定", " · ", s.seq, " 班"), /* @__PURE__ */ createElement("br", null), readableTime(s.rawTime, plan.weeks), s.registration?.preference && /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("br", null), s.registration.preference))), /* @__PURE__ */ createElement("p", { class: "inline-note" }, "排课沿用系统登记的班次。报名、候补和选课结果在学校系统确认。")) : /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("p", { class: "meta" }, wish.code, " · 候选 ", wish.sections.filter((s) => wish.chosen.includes(s.seq)).length, " / ", wish.sections.length, " 班"), wish.sections.length === 1 && /* @__PURE__ */ createElement("span", { class: "single-teacher" }, wish.sections[0].teacher.trim() || "教师待定", " · ", wish.sections[0].seq, " 班"), /* @__PURE__ */ createElement("fieldset", null, /* @__PURE__ */ createElement("legend", { class: "sr-only" }, wish.name, "的候选教学班"), teacherGroups(wish.sections).map(([teacher, sections2]) => /* @__PURE__ */ createElement("details", { class: "teacher-group", key: teacher }, /* @__PURE__ */ createElement("summary", null, /* @__PURE__ */ createElement("span", { class: "group-title" }, /* @__PURE__ */ createElement("strong", null, teacher), /* @__PURE__ */ createElement("small", null, "候选 ", sections2.filter((s) => wish.chosen.includes(s.seq)).length, " / ", sections2.length, " 班"))), /* @__PURE__ */ createElement("div", { class: "teacher-sections" }, sections2.map((section) => /* @__PURE__ */ createElement("label", { class: `section-choice ${wish.chosen.includes(section.seq) ? "checked" : ""}`, key: section.seq }, /* @__PURE__ */ createElement("input", { type: "checkbox", checked: wish.chosen.includes(section.seq), "aria-label": `${teacher} · ${section.seq} 班 · ${readableTime(section.rawTime, plan.weeks)}`, onChange: (event) => {
      const checked = event.currentTarget.checked;
      store.update((p) => ({ ...p, wishes: p.wishes.map((w) => w.code === wish.code ? { ...w, chosen: checked ? [...w.chosen, section.seq] : w.chosen.filter((seq) => seq !== section.seq) } : w) }));
    } }), /* @__PURE__ */ createElement("span", null, /* @__PURE__ */ createElement("strong", null, section.seq, " 班"), /* @__PURE__ */ createElement("small", null, readableTime(section.rawTime, plan.weeks)), (section.secondary || section.labUrl) && /* @__PURE__ */ createElement("small", { class: "attention" }, "有", section.secondary ? "二级课" : "实验", "信息待核对")))))))), wish.chosen.some((seq) => !wish.sections.some((s) => s.seq === seq)) && /* @__PURE__ */ createElement("div", { class: "inline-error" }, "原选班次已不在查询结果中。", /* @__PURE__ */ createElement("button", { class: "text-button", onClick: () => store.update((p) => ({ ...p, wishes: p.wishes.map((w) => w.code === wish.code ? { ...w, chosen: w.chosen.filter((seq) => w.sections.some((s) => s.seq === seq)) } : w) })) }, "移除失效班次"))))))), /* @__PURE__ */ createElement("section", { class: "fixed-section" }, /* @__PURE__ */ createElement("p", { class: "meta" }, fixed ? `学校记录 ${fixed.length} 门，排在心愿课程前面。` : loading ? "正在读取学校课程记录。" : "学校记录待核对，请刷新重试。"), /* @__PURE__ */ createElement("button", { class: "button ghost full", disabled: loading || busy, onClick: refresh }, loading ? "正在读取课程…" : "刷新学校课程信息"), /* @__PURE__ */ createElement("details", { class: "registration-help" }, /* @__PURE__ */ createElement("summary", null, "预选、候补与选课结果"), /* @__PURE__ */ createElement("p", null, "预选是报名。报名人数超过容量时，学校在预选结束后抽签；候补需要等待递补。系统列表中的记录不等于最终选课结果。"), /* @__PURE__ */ createElement("a", { href: POLICY_SOURCES.enrollment, target: "_blank", rel: "noopener" }, "选课管理办法"), semester === "2026-2027-2" && /* @__PURE__ */ createElement(Fragment, null, " · ", /* @__PURE__ */ createElement("a", { href: POLICY_SOURCES.spring2027, target: "_blank", rel: "noopener" }, "本学期安排")))), /* @__PURE__ */ createElement("details", { class: "preference-help" }, /* @__PURE__ */ createElement("summary", null, "排序与周次说明"), /* @__PURE__ */ createElement("p", null, "已知时段无冲突的方案排在前面。两组各自按早八和课量偏好排序，所有方案均保留。早八按全学期占用早八时段的次数计算。课量分布按每周每日占用时长的方差计算，再取全学期平均值。方差大更集中，方差小更平均。重叠时段在这两项指标中只计一次。"), /* @__PURE__ */ createElement("p", null, "全周、单双周按教学周数展开。前八周为第 1–8 周，后八周为第 9–16 周。默认 16 周，请按本学期安排调整。"))), /* @__PURE__ */ createElement("div", { class: "main-panel" }, /* @__PURE__ */ createElement("h2", { class: "sr-only" }, "拟排课表"), /* @__PURE__ */ createElement("section", { class: "preferences", "aria-label": "排课偏好" }, /* @__PURE__ */ createElement("label", { class: "check-label" }, /* @__PURE__ */ createElement("input", { type: "checkbox", checked: plan.preferences.earlyFirst, onChange: (e) => updatePreferences({ earlyFirst: e.currentTarget.checked }) }), "早八少的优先"), /* @__PURE__ */ createElement("label", null, "课量分布", /* @__PURE__ */ createElement("select", { value: plan.preferences.distribution, onChange: (e) => updatePreferences({ distribution: e.currentTarget.value }) }, /* @__PURE__ */ createElement("option", { value: "compact" }, "更集中"), /* @__PURE__ */ createElement("option", { value: "balanced" }, "更平均"), /* @__PURE__ */ createElement("option", { value: "original" }, "保持生成顺序"))), /* @__PURE__ */ createElement("label", null, "教学周数", /* @__PURE__ */ createElement("input", { class: "weeks-input", "aria-label": "教学周数", type: "number", min: "1", max: "30", value: plan.weeks, onChange: (e) => {
      const weeks = Number(e.currentTarget.value);
      if (Number.isInteger(weeks) && weeks >= 1 && weeks <= 30) store.update((p) => ({ ...p, weeks }));
    } })), /* @__PURE__ */ createElement("button", { class: "button primary", disabled: loading || busy || fixed === null || !!missing.length || !!stale.length || !plan.wishes.length && !fixed?.length, onClick: generate }, busy ? "正在计算…" : "生成全部方案")), /* @__PURE__ */ createElement("div", { "aria-live": "polite" }, error && /* @__PURE__ */ createElement("div", { class: "alert error", role: "alert" }, error), notice && /* @__PURE__ */ createElement("div", { class: "status" }, notice), !!missing.length && /* @__PURE__ */ createElement("div", { class: "alert warning" }, "请为", missing.map((w) => `《${w.name}》`).join("、"), "勾选至少一个教学班。"), busy && /* @__PURE__ */ createElement("div", { class: "alert working" }, /* @__PURE__ */ createElement("span", { class: "spinner" }), "已找到 ", progress.found.toLocaleString(), " 个方案，正在继续枚举。", /* @__PURE__ */ createElement("button", { class: "text-button", onClick: () => {
      stopWorker();
      setBusy(false);
      setNotice("计算已停止。重新生成可枚举全部方案。");
    } }, "停止计算"))), !result && !busy && /* @__PURE__ */ createElement("div", { class: "welcome" }, /* @__PURE__ */ createElement("h3", null, plan.wishes.length ? "尚未生成方案" : "暂无心愿课程"), /* @__PURE__ */ createElement("p", null, plan.wishes.length ? "确认左侧的教学班，点击“生成全部方案”。" : "在开课信息中加入心愿，再回到这里排课。"), /* @__PURE__ */ createElement("small", null, "心愿和偏好保存在本机，选课仍在学校系统完成。")), result && !sorted.length && /* @__PURE__ */ createElement("section", { class: "no-solution" }, /* @__PURE__ */ createElement("h3", null, "当前没有教学班组合"), /* @__PURE__ */ createElement("p", null, "请为每门心愿课程选择至少一个教学班。")), current && result && /* @__PURE__ */ createElement("section", { class: "results" }, /* @__PURE__ */ createElement("div", { class: "results-heading" }, /* @__PURE__ */ createElement("h3", null, "方案 ", index + 1, " ", /* @__PURE__ */ createElement("span", { class: "result-total" }, "/ ", sorted.length.toLocaleString())), /* @__PURE__ */ createElement("div", { class: "metrics" }, /* @__PURE__ */ createElement("span", null, "早八 ", /* @__PURE__ */ createElement("b", null, current.early), " 次 / 学期"), /* @__PURE__ */ createElement("span", null, "课量方差 ", /* @__PURE__ */ createElement("b", null, current.variance.toFixed(2))))), /* @__PURE__ */ createElement("div", { class: "result-controls" }, /* @__PURE__ */ createElement("div", { class: "pager" }, /* @__PURE__ */ createElement("button", { class: "button ghost", disabled: index === 0, onClick: () => setIndex((i) => i - 1), "aria-label": "上一个方案" }, "←"), /* @__PURE__ */ createElement("label", null, "方案", /* @__PURE__ */ createElement("input", { "aria-label": "方案编号", type: "number", min: "1", max: sorted.length, value: index + 1, onChange: (e) => setIndex(Math.max(0, Math.min(sorted.length - 1, (Number(e.currentTarget.value) || 1) - 1))) })), /* @__PURE__ */ createElement("span", null, "/ ", sorted.length.toLocaleString()), /* @__PURE__ */ createElement("button", { class: "button ghost", disabled: index === sorted.length - 1, onClick: () => setIndex((i) => i + 1), "aria-label": "下一个方案" }, "→")), /* @__PURE__ */ createElement("details", { class: "solution-picker" }, /* @__PURE__ */ createElement("summary", null, "方案列表"), /* @__PURE__ */ createElement("div", { class: "solution-menu" }, /* @__PURE__ */ createElement("p", { class: "meta" }, "已知时段无冲突 ", conflictFreeCount.toLocaleString(), " 个 · 有冲突 ", (sorted.length - conflictFreeCount).toLocaleString(), " 个"), /* @__PURE__ */ createElement("div", { class: "solution-strip", "aria-label": "方案列表" }, sorted.map((s, n) => {
      return /* @__PURE__ */ createElement("button", { class: n === index ? "active" : "", "aria-pressed": n === index, key: n, onClick: (event) => {
        setIndex(n);
        event.currentTarget.closest("details").open = false;
      } }, /* @__PURE__ */ createElement("strong", null, "方案 ", n + 1), /* @__PURE__ */ createElement("small", { class: s.conflictPairs ? "conflict-tag" : "" }, s.conflictPairs ? `${s.conflictPairs} 对课程冲突` : "已知时段无冲突"), /* @__PURE__ */ createElement("small", null, "早八 ", s.early, " 次 · 方差 ", s.variance.toFixed(2)));
    })))), /* @__PURE__ */ createElement("button", { class: `review-button ${review.conflicts.length ? "has-conflicts" : ""}`, onClick: () => reviewDialog.current.showModal() }, review.conflicts.length ? `${current.conflictPairs} 对冲突 · 核对条件` : "已知时段无冲突", warnings.length ? ` · ${warnings.length} 项待核对` : ""), /* @__PURE__ */ createElement("details", { class: "course-visibility" }, /* @__PURE__ */ createElement("summary", null, "课程显示（", sections.length - hiddenCount, "/", sections.length, "）"), /* @__PURE__ */ createElement("div", { class: "visibility-menu" }, /* @__PURE__ */ createElement("p", { class: "meta" }, "勾选要显示的课程。隐藏课程仍参与排课和冲突判断。"), /* @__PURE__ */ createElement("div", { class: "visibility-actions" }, /* @__PURE__ */ createElement("button", { class: "text-button", disabled: !result.fixed.length, onClick: () => store.update((p) => ({ ...p, hiddenCourseCodes: [.../* @__PURE__ */ new Set([...p.hiddenCourseCodes || [], ...result.fixed.map((s) => s.code)])] })) }, "隐藏系统记录的课程"), /* @__PURE__ */ createElement("button", { class: "text-button", onClick: () => store.update((p) => ({ ...p, hiddenCourseCodes: [] })) }, "全部显示")), /* @__PURE__ */ createElement("div", { class: "visibility-list" }, sections.map((s) => /* @__PURE__ */ createElement("label", { class: "visibility-choice", key: sectionKey(s) }, /* @__PURE__ */ createElement("input", { type: "checkbox", checked: !hidden.has(s.code), "aria-label": `在课表中显示${s.name}`, onChange: (e) => setCourseVisible(s.code, e.currentTarget.checked) }), /* @__PURE__ */ createElement("span", null, /* @__PURE__ */ createElement("strong", null, s.name), /* @__PURE__ */ createElement("small", null, s.teacher || "教师待定", " · ", s.seq, " 班")), /* @__PURE__ */ createElement(EnrollmentStatus, { enrolled: fixedKeys.has(sectionKey(s)), section: s })))))), /* @__PURE__ */ createElement("label", { class: "week-picker" }, "查看", /* @__PURE__ */ createElement("select", { "aria-label": "查看教学周", value: week, onChange: (e) => setWeek(Number(e.currentTarget.value)) }, /* @__PURE__ */ createElement("option", { value: "0" }, "全学期总览"), teachingWeeks(plan.weeks).map((week2) => /* @__PURE__ */ createElement("option", { value: week2, key: week2 }, "第 ", week2, " 周"))))), /* @__PURE__ */ createElement("div", { class: "zoom-controls" }, /* @__PURE__ */ createElement("label", null, "课表缩放", /* @__PURE__ */ createElement("input", { type: "range", "aria-label": "课表缩放", min: "70", max: "160", step: "10", value: zoom, onInput: (e) => setZoom(Number(e.currentTarget.value)) }), /* @__PURE__ */ createElement("output", null, zoom, "%")), /* @__PURE__ */ createElement("button", { class: "text-button", onClick: () => setZoom(100) }, "适应窗口"), /* @__PURE__ */ createElement("label", { class: "weekend-toggle" }, /* @__PURE__ */ createElement("input", { type: "checkbox", checked: !plan.hideWeekends, onChange: (e) => store.update((p) => ({ ...p, hideWeekends: !e.currentTarget.checked })) }), "显示周末"), /* @__PURE__ */ createElement("span", { class: "enrollment-summary", "aria-label": "选课状态图例" }, /* @__PURE__ */ createElement("span", { class: "status-legend-item", title: "杏色底：学校系统中的记录，状态详见课程" }, /* @__PURE__ */ createElement("i", { class: "legend-swatch enrolled", "aria-hidden": "true" }), recordedLabels.length === 1 ? recordedLabels[0] : "系统记录", " ", result.fixed.length, " 门"), /* @__PURE__ */ createElement("span", { class: "status-legend-item", title: "浅灰底：仅加入本机心愿" }, /* @__PURE__ */ createElement("i", { class: "legend-swatch draft", "aria-hidden": "true" }), "仅心愿 ", sections.length - result.fixed.length, " 门"), hiddenCount > 0 && /* @__PURE__ */ createElement("span", null, "已隐藏 ", hiddenCount, " 门"), plan.hideWeekends && weekendCount > 0 && /* @__PURE__ */ createElement("span", null, "周末 ", weekendCount, " 门未显示"))), /* @__PURE__ */ createElement(Timetable, { sections, fixed: fixedKeys, hidden, week, conflicts: review.conflicts, zoom, hideWeekends: !!plan.hideWeekends, onHide: (code) => setCourseVisible(code, false) }), /* @__PURE__ */ createElement("dialog", { class: "review-dialog", ref: reviewDialog, "aria-labelledby": "review-title" }, /* @__PURE__ */ createElement("div", { class: "dialog-heading" }, /* @__PURE__ */ createElement("h3", { id: "review-title" }, "方案 ", index + 1, " · 课程提醒"), /* @__PURE__ */ createElement("button", { class: "button ghost", onClick: () => reviewDialog.current.close() }, "关闭")), /* @__PURE__ */ createElement(ConflictRules, { review, semester }), !!warnings.length && /* @__PURE__ */ createElement("section", { class: "alert warning" }, /* @__PURE__ */ createElement("h4", null, warnings.length, " 项课程安排待核对"), /* @__PURE__ */ createElement("ul", null, warnings.map((warning, i) => /* @__PURE__ */ createElement("li", { key: i }, warning)))), sections.some((s) => !s.meetings.length) && /* @__PURE__ */ createElement("div", { class: "alert warning" }, /* @__PURE__ */ createElement("strong", null, "尚未放入时间格的课程"), /* @__PURE__ */ createElement("ul", null, sections.filter((s) => !s.meetings.length).map((s) => /* @__PURE__ */ createElement("li", { key: sectionKey(s) }, /* @__PURE__ */ createElement("a", { href: s.url, target: "_blank", rel: "noopener" }, sectionLabel(s)), " · ", s.rawTime || "时间待定"))))))))));
  }

  // src/storage.ts
  function createStore(semester) {
    const key = `thu-course-planner:v1:${semester}`;
    const listeners = /* @__PURE__ */ new Set();
    let current = false ? JSON.parse(localStorage.getItem(key) || "null") || emptyPlan() : GM_getValue(key, emptyPlan());
    const notify = () => listeners.forEach((fn) => fn());
    if (false) {
      window.addEventListener("storage", (event) => {
        if (event.key === key) {
          current = JSON.parse(event.newValue || "null") || emptyPlan();
          notify();
        }
      });
    } else {
      GM_addValueChangeListener(key, (_key, _previous, next, remote) => {
        if (remote) {
          current = next;
          notify();
        }
      });
    }
    return {
      get: () => current,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      update(change) {
        current = false ? JSON.parse(localStorage.getItem(key) || "null") || emptyPlan() : GM_getValue(key, emptyPlan());
        current = change(current);
        if (false) localStorage.setItem(key, JSON.stringify(current));
        else GM_setValue(key, current);
        notify();
      }
    };
  }

  // src/style.css
  var style_default = `:host {
  all: initial; display: block; color: #35342f;
  font: 14px/1.6 Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; color-scheme: light;
  --canvas: #faf9f5; --paper: #fffefa; --wash: #eeede7; --line: #e6e4dd;
  --muted: #706e66; --accent: #a65b3d; --mono: Consolas, "SFMono-Regular", monospace;
}
* { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: #cecbc2 transparent; }
h1, h2, h3, h4, p { margin: 0; }
h2, h3 { font-size: 15px; }
a { color: var(--accent); text-underline-offset: 3px; }
a:hover { color: #7e402b; }
button, input, select { font: inherit; }
button, summary { cursor: pointer; }
button { line-height: 1.4; }
button:disabled { opacity: .42; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
input[type=checkbox] { accent-color: var(--accent); width: 15px; height: 15px; margin: 3px 0 0; flex: none; }
select, input[type=number] { border: 0; border-radius: 7px; padding: 6px 8px; background: var(--wash); color: #45433c; }
select { max-width: 100%; }
fieldset { border: 0; padding: 0; margin: 0; }
small { font-size: 12px; }
.planner { background: var(--canvas); text-align: left; min-width: 320px; }
.planner.planning { height: calc(100dvh - 16px); display: flex; flex-direction: column; overflow: hidden; }
.toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 22px; padding: 13px 24px 10px; min-height: 58px; }
.toolbar, .tabs { flex: none; }
.toolbar h1 { font: 600 24px/1.25 Georgia, "Times New Roman", serif; letter-spacing: -.8px; white-space: nowrap; color: #39372f; }
.brand-draft { color: var(--accent); font-weight: 400; font-style: italic; }
.semester, .wish-total { font-size: 12px; color: var(--muted); }
.wish-total { font-variant-numeric: tabular-nums; }
.preview-tag { padding: 2px 7px; border-radius: 5px; background: var(--wash); font-size: 11px; color: var(--muted); }
.toolbar-action { margin-left: auto; }
.button { display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 8px; padding: 8px 13px; font-size: 12px; font-weight: 500; text-decoration: none; white-space: nowrap; transition: background .15s; }
.primary { background: #b66b4b; color: #fffdfa; }
.primary:hover { background: #a15b3e; color: #fffdfa; }
.ghost { background: var(--wash); color: #5a574e; }
.ghost:hover { background: #e5e2d9; color: #35342f; }
.full { width: 100%; }
.text-button { border: 0; border-radius: 5px; background: none; color: #777166; padding: 3px 5px; font-size: 12px; }
.text-button:hover { background: var(--wash); color: var(--accent); }
.catalog-note { padding: 0 24px 12px; color: var(--muted); font-size: 12px; }
.tabs { display: flex; align-items: center; gap: 7px; padding: 0 24px 10px; }
.tabs button { padding: 6px 12px; border: 0; border-radius: 7px; color: var(--muted); background: none; font-size: 12px; }
.tabs button:hover { background: var(--wash); }
.tabs .selected { background: #e9e6dd; color: #4b463d; font-weight: 600; }
.tabs > span { margin-left: auto; font-size: 11px; color: var(--muted); }
.workspace { display: grid; grid-template-columns: 252px minmax(0, 1fr); flex: 1; min-height: 0; gap: 26px; width: 100%; max-width: 1760px; margin: 0 auto; padding: 4px 24px 20px; }
.sidebar { min-width: 0; min-height: 0; overflow: auto; padding: 18px 15px; background: #f0eee7; border-radius: 12px; scrollbar-gutter: stable; }
.main-panel { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.main-panel > [aria-live] { flex: none; max-height: 110px; overflow: auto; }
.section-title { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.section-title h2, .panel-title { font-size: 13px; font-weight: 600; color: #504b42; }
.panel-title { margin: 0 0 10px; }
.count { color: #8a8070; font-size: 12px; font-variant-numeric: tabular-nums; }
.wish { padding: 4px 0; }
.hidden-wish > details > summary { color: #8b8478; }
.course-group > summary { padding: 8px 5px; border-radius: 7px; color: #444039; }
.course-group > summary:hover, .teacher-group > summary:hover { background: #e7e4db; }
.course-group > summary, .teacher-group > summary { list-style: none; }
.course-group > summary::-webkit-details-marker, .teacher-group > summary::-webkit-details-marker { display: none; }
.course-group > summary::before, .teacher-group > summary::before { content: ''; display: inline-block; width: 5px; height: 5px; border-right: 1.5px solid #a2998b; border-bottom: 1.5px solid #a2998b; transform: rotate(-45deg); margin: 0 9px 2px 0; }
.course-group[open] > summary::before, .teacher-group[open] > summary::before { transform: rotate(45deg); margin-bottom: 4px; }
.single-teacher { display: block; margin: 4px 0 0 16px; color: #797267; font-size: 12px; font-weight: 400; }
.enrollment-status { display: inline-flex; align-items: center; gap: 5px; flex: none; font-size: 11px; line-height: 1.5; white-space: nowrap; color: #817c72; }
.enrollment-status::before { content: ''; width: 5px; height: 5px; border: 1px solid currentColor; border-radius: 50%; }
.enrollment-status.enrolled { color: #9a593e; }
.enrollment-status.enrolled::before { background: currentColor; }
.enrollment-status.unknown { color: #927136; }
.wish-status { display: flex; align-items: center; gap: 8px; margin: 4px 0 0 16px; color: var(--muted); }
.group-title { display: inline-flex; align-items: baseline; justify-content: space-between; gap: 8px; width: calc(100% - 18px); vertical-align: top; }
.group-title strong { font-size: 14px; font-weight: 550; overflow-wrap: anywhere; }
.group-title small { color: #797165; white-space: nowrap; font-size: 11px; font-weight: 400; }
.wish-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; margin: 8px 5px 8px 16px; font-size: 12px; }
.visibility-toggle { background: #e4e0d6; color: #6c5846; }
.registered-details { margin-left: 16px; }
.registered-details strong { font-weight: 500; color: #5b5145; }
.registration-help { color: #7b705f; font-size: 11px; }
.registration-help p { margin: 7px 0; }
.wish .text-button { flex: none; }
.teacher-group { margin: 3px 0 3px 12px; }
.teacher-group > summary { padding: 6px; border-radius: 6px; }
.teacher-group .group-title strong { font-size: 12px; }
.teacher-sections { padding-left: 14px; padding-bottom: 5px; }
.meta { font-size: 12px; color: var(--muted); margin: 5px 0 8px; }
.wish > details > .meta, .wish > details > .inline-note { margin-left: 16px; }
.section-choice { display: flex; gap: 8px; padding: 7px; border-radius: 6px; margin-top: 3px; cursor: pointer; }
.section-choice.checked { background: #e3ddd0; }
.section-choice strong { display: block; font-size: 12px; font-weight: 600; }
.section-choice small { display: block; color: #7c7365; line-height: 1.6; }
.section-choice .attention { color: #8c6633; }
.fixed-section { margin-top: 24px; padding-top: 18px; border-top: 1px solid #e0dcd1; }
.fixed-section details { margin: 10px 0; font-size: 12px; }
.fixed-section .button { margin-top: 8px; background: #e4e0d6; }
.empty-wishes { padding: 12px 0; }
.empty-wishes p { margin-bottom: 10px; color: var(--muted); }
.inline-note { background: #e5dfd3; border-radius: 6px; padding: 7px; font-size: 12px; }
.inline-error { margin-top: 8px; font-size: 12px; color: #a44737; }
.preferences { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 9px 17px; padding: 2px 0 12px; border-bottom: 1px solid var(--line); }
.preferences > label { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #716b60; }
.preferences .primary { margin-left: auto; }
.check-label { white-space: nowrap; }
.weeks-input { width: 56px; }
.preference-help { margin-top: 22px; font-size: 12px; color: #766e60; }
.preference-help p { margin-top: 7px; max-width: 850px; }
.alert { padding: 10px 12px; margin: 10px 0; font-size: 12px; border-radius: 8px; }
.alert ul { margin-bottom: 0; padding-left: 20px; }
.error { color: #984935; background: #f6e7df; }
.warning { color: #846735; background: #f5eddb; }
.working { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; color: #706650; background: #eeebe0; }
.status { margin: 10px 0; color: var(--muted); font-size: 12px; }
.welcome { padding: 40px 18px; margin-top: 14px; text-align: center; }
.welcome h3 { margin-bottom: 10px; font-size: 20px; font-weight: 500; }
.welcome p { color: #777065; }
.welcome small { display: block; margin-top: 12px; color: var(--muted); }
.results, .no-solution { margin-top: 15px; }
.results { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.no-solution h3 { margin-bottom: 8px; }
.results-heading { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 12px; }
.results-heading h3 { font-size: 22px; font-weight: 500; letter-spacing: -.5px; }
.result-total { margin-left: 4px; color: #837b6e; font-size: 13px; font-weight: 400; letter-spacing: 0; }
.metrics { display: flex; gap: 18px; color: #786f62; font-size: 12px; }
.metrics b { color: #5f5649; font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums; }
.result-controls { display: flex; flex: none; align-items: center; flex-wrap: wrap; gap: 7px 10px; margin: 9px 0; }
.result-controls label { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.week-picker { margin-left: auto; color: #81786a; }
.pager { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #81786a; }
.pager input { width: 50px; padding: 5px 6px; text-align: center; }
.pager .button { padding: 5px 9px; background: none; font-size: 15px; }
.pager .button:hover { background: var(--wash); }
.solution-picker, .course-visibility { position: relative; font-size: 12px; }
.solution-picker > summary, .course-visibility > summary { padding: 6px 8px; border-radius: 6px; color: #73695b; }
.solution-picker > summary:hover, .course-visibility > summary:hover { background: var(--wash); }
.solution-menu, .visibility-menu { position: absolute; top: calc(100% + 6px); overflow: auto; padding: 12px; border: 0; border-radius: 12px; background: var(--paper); box-shadow: 0 8px 32px #3d33201f, 0 2px 6px #3d33200d; }
.visibility-menu { right: 0; z-index: 4; width: min(360px, 65vw); max-height: min(380px, 55dvh); }
.visibility-actions { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.result-controls .visibility-choice { display: flex; align-items: start; gap: 8px; padding: 9px 5px; border-radius: 6px; cursor: pointer; }
.visibility-choice:hover { background: #f3f0e8; }
.visibility-choice > span:not(.enrollment-status) { flex: 1; min-width: 0; }
.visibility-choice strong, .visibility-choice small { display: block; overflow-wrap: anywhere; }
.visibility-choice strong { font-weight: 500; }
.visibility-choice small { color: var(--muted); }
.solution-menu { left: 0; z-index: 3; width: min(460px, 55vw); max-height: 320px; }
.solution-strip { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; }
.solution-strip button { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 10px; border: 0; border-radius: 8px; background: #f3f1eb; text-align: left; color: #81786a; }
.solution-strip button:hover { background: #eae6db; }
.solution-strip .active { background: #ebd8ca; color: #8b5a40; }
.solution-strip strong { font-size: 13px; color: #54483b; }
.solution-strip small { font-size: 11px; }
.conflict-tag { color: #ac6045; }
.review-button { padding: 6px 9px; font-size: 12px; border: 0; border-radius: 6px; background: #e9ece1; color: #62704d; }
.review-button.has-conflicts { color: #a35c40; background: #f2e5da; }
.review-dialog { width: min(760px, 90vw); max-height: 85dvh; overflow: auto; border: 0; border-radius: 16px; padding: 24px; color: #484136; background: var(--canvas); box-shadow: 0 18px 60px #2a241433; }
.review-dialog::backdrop { background: #2e281c55; }
.dialog-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
.zoom-controls { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; color: var(--muted); font-size: 11px; }
.zoom-controls label { display: flex; align-items: center; gap: 6px; }
.zoom-controls input[type=range] { width: 76px; height: 4px; accent-color: #a29782; }
.zoom-controls output { min-width: 32px; font-variant-numeric: tabular-nums; }
.zoom-controls .text-button { font-size: 11px; }
.zoom-controls > span { margin-left: auto; font-size: 11px; }
.enrollment-summary, .status-legend-item { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 5px; }
.enrollment-summary { column-gap: 13px; }
.legend-swatch { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 15px; border-radius: 4px; font-size: 10px; font-style: normal; line-height: 1; }
.legend-swatch.enrolled { background: #e5cdbb; color: #875638; }
.legend-swatch.draft { background: #eceae4; color: #9b9486; }
.legend-swatch.enrolled::after { content: '•'; }
.legend-swatch.draft::after { content: '○'; }
.rule-panel { padding: 16px; margin-bottom: 12px; border-radius: 10px; background: #f2ecdd; color: #7e6541; font-size: 13px; }
.rule-panel h4 { font-size: 14px; margin-bottom: 6px; }
.rule-panel p { margin: 7px 0; }
.rule-panel details { margin-top: 8px; }
.rule-panel li { margin: 8px 0; }
.rule-notice { padding: 8px 10px; border-radius: 6px; background: #eadace; color: #945d40; }
.conflicts { display: grid; gap: 8px; margin-top: 10px; }
.conflict { display: flex; flex-direction: column; gap: 4px; border-radius: 8px; padding: 12px; background: #faf7ef; font-size: 13px; }
.conflict small { color: #a16b4d; }
.clear-status { margin-bottom: 10px; color: #66754e; font-size: 13px; }
.table-scroll { flex: 1; min-height: 0; overflow: auto; border-radius: 10px; background: var(--paper); }
.timetable { display: grid; grid-template-columns: calc(55px * var(--schedule-zoom)) repeat(var(--day-count),minmax(0,1fr)); grid-template-rows: calc(32px * var(--schedule-zoom)) repeat(6,minmax(0,1fr)); background: var(--paper); font-size: calc(12px * var(--schedule-zoom)); }
.timetable thead, .timetable tbody, .timetable tr { display: contents; }
.timetable th, .timetable td { position: relative; min-width: 0; min-height: 0; border-right: 1px solid #f0eee7; border-bottom: 1px solid #eeece5; padding: 4px; overflow: hidden; }
.timetable th:last-child, .timetable td:last-child { border-right: 0; }
.timetable tr:last-child td, .timetable tr:last-child th { border-bottom: 0; }
.timetable thead th { display: flex; align-items: center; justify-content: center; background: #f3f1ea; color: #786d5c; font-size: calc(12px * var(--schedule-zoom)); font-weight: 400; }
.timetable tbody th { display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 2px; background: #f9f7f1; color: #807565; font: calc(10px * var(--schedule-zoom))/1.5 var(--mono); }
.timetable tbody th b { display: block; margin-bottom: 2px; color: #786d5b; font-size: calc(12px * var(--schedule-zoom)); font-weight: 400; }
.timetable tbody th span { display: block; }
.cell-events { position: relative; height: 100%; min-height: 0; }
.course { position: relative; display: flex; height: 100%; min-height: 0; flex-direction: column; overflow: hidden; border: 0; border-radius: 6px; line-height: 1.4; transition: transform .26s cubic-bezier(.2,.7,.2,1), opacity .18s, box-shadow .26s, filter .15s; }
.course-link { display: flex; flex: 1; min-height: 0; flex-direction: column; padding: 6px 7px; color: inherit; text-decoration: none; }
.course-link:hover { color: inherit; }
.course:hover { filter: brightness(.97); }
.course::after { position: absolute; top: 5px; right: 5px; font-size: calc(10px * var(--schedule-zoom)); line-height: 1.4; }
.course.enrolled-course, .course.enrolled-course:hover { background: #e5cdbb; color: #714b34; }
.course.enrolled-course::after { content: '•'; color: #956b4d; }
.course.draft-course, .course.draft-course:hover { background: #eeece6; color: #686154; }
.course.draft-course::after { content: '○'; color: #a59a87; }
.course.muted-course { opacity: .24; }
.course-hide { position: absolute; right: 3px; top: 2px; z-index: 2; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 5px; background: #fff9; color: inherit; font-size: 16px; opacity: 0; pointer-events: none; transition: opacity .15s; }
.course:is(:hover,:focus-within) .course-hide { opacity: 1; pointer-events: auto; }
.course:is(:hover,:focus-within)::after { visibility: hidden; }
.course strong { flex: none; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; padding-right: 8px; font-size: calc(13px * var(--schedule-zoom)); font-weight: 600; }
.course span, .course small { flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: calc(11px * var(--schedule-zoom)); opacity: .85; }
.course small { margin-top: 1px; font-size: calc(10px * var(--schedule-zoom)); opacity: .65; }
.timetable td.has-stack { overflow: visible; z-index: 1; transition: z-index 0s .26s; }
.timetable td.has-stack:is(:hover,:focus-within) { z-index: 20; transition-delay: 0s; }
.stacked { margin-right: 6px; height: calc(100% - 6px); }
.stacked .course { position: absolute; inset: 0; z-index: calc(20 - var(--order)); transform: translate(calc(var(--layer) * 3px), calc(var(--layer) * 3px)); box-shadow: 0 0 0 1px var(--paper); }
.stacked .course:not(:first-of-type) { pointer-events: none; }
.stacked::before { content: ''; position: absolute; top: 0; left: 0; width: 100%; height: calc(100% + 6px); }
.stacked:is(:hover,:focus-within)::before { width: calc(100% + var(--stack-span)); left: var(--stack-left); }
.stacked:is(:hover,:focus-within) .course { transform: translateX(var(--fan-x)); pointer-events: auto; box-shadow: 0 5px 18px #44382426; }
.stacked:is(:hover,:focus-within) .course:is(:hover,:focus-within) { z-index: 30; }
.stack-count { position: absolute; bottom: 2px; right: 2px; z-index: 25; padding: 1px 4px; border-radius: 4px; background: #fffaf1e8; color: #8b6144; font-size: 9px; pointer-events: none; transition: opacity .15s; }
.stacked:is(:hover,:focus-within) .stack-count { opacity: 0; }
.stacked .course small { display: none; }
.timetable .clash-cell { background: #fbf1e8; }
.clash-marker { position: absolute; right: 1px; top: 0; z-index: 1; width: 12px; height: 12px; border-radius: 50%; text-align: center; line-height: 12px; background: #b56e4f; color: #fff8ef; font-size: 9px; font-weight: 600; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
.spinner { width: 12px; height: 12px; border: 2px solid #d8cebb; border-top-color: #ad7653; border-radius: 50%; animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media(max-width:1100px) {
  .workspace { grid-template-columns: 220px minmax(0,1fr); gap: 18px; padding: 4px 18px 16px; }
  .sidebar { padding: 14px 10px; }
  .toolbar { padding-left: 18px; padding-right: 18px; }
  .tabs { padding-left: 18px; padding-right: 18px; }
  .group-title { flex-wrap: wrap; gap: 2px 6px; }
  .metrics { gap: 10px; }
  .preferences { gap: 8px 10px; }
}
@media(max-width:780px) {
  .toolbar { gap: 7px 14px; padding: 10px 12px; }
  .toolbar h1 { font-size: 21px; }
  .toolbar-action { margin-left: 0; }
  .wish-total, .tabs > span { display: none; }
  .tabs { padding-left: 12px; }
  .workspace { grid-template-columns: 170px minmax(0,1fr); gap: 12px; padding: 4px 12px 12px; }
  .sidebar { padding: 12px 7px; }
  .group-title { flex-direction: column; gap: 0; }
  .zoom-controls > span { margin-left: 0; }
  .preferences .primary { margin-left: 0; }
  .results-heading { align-items: start; }
  .metrics { flex-wrap: wrap; justify-content: end; gap: 4px 10px; }
}
@media(max-height:760px) {
  .toolbar { min-height: 52px; padding-top: 10px; padding-bottom: 8px; }
  .results { margin-top: 10px; }
  .result-controls { margin: 6px 0; }
  .zoom-controls { margin-bottom: 8px; }
  .course-link { padding-top: 3px; padding-bottom: 3px; }
}
@media(prefers-reduced-motion:reduce) { .spinner { animation: none; } .course, .button, .course-hide, .stack-count { transition: none; } }
`;

  // src/main.tsx
  var page = readPageContext(document, new URL(location.href));
  if (page && !document.getElementById("thu-course-planner")) {
    const { semester, mode } = page;
    const store = createStore(semester);
    const source = new CourseSource(semester);
    const originalElements = Array.from(document.body.children).filter((e) => e instanceof HTMLElement && !["SCRIPT", "STYLE", "LINK"].includes(e.tagName));
    const originalVisibility = new Map(originalElements.map((e) => [e, e.hidden]));
    const host = document.createElement("div");
    host.id = "thu-course-planner";
    host.style.cssText = "display:block;width:100%;text-align:left;";
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = document.createElement("style");
    sheet.textContent = style_default;
    shadow.append(sheet);
    const mount = document.createElement("div");
    shadow.append(mount);
    document.body.prepend(host);
    const showOriginal = (visible) => originalElements.forEach((e) => {
      e.hidden = visible ? !!originalVisibility.get(e) : true;
    });
    render(/* @__PURE__ */ createElement(App, { ...{ semester, store, source, showOriginal, mode } }), mount);
    if (mode === "catalog") {
      const table = offeringTable(document);
      if (table) mountCatalogActions(table, store, semester, new URL(location.href));
    }
  }
})();
