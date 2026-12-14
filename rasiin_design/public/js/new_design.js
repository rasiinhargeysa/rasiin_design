/* ==========================================================
   Custom navbar + Page + Workspace override (Frappe)
   ========================================================== */

const NAV_MAX_VISIBLE = 11 // items shown in the bar before "More"
let _dd_counter = 0

/* ---------- helpers ---------- */

const esc = (v) => frappe.utils.escape_html(v == null ? "" : String(v))
const slug = (v) => String(v || "").replace(/\s/g, "-").toLowerCase()

function navKey() {
  // per-user key so users sharing a browser never see each other's menu
  return `navdata_${frappe.session.user}`
}

function getNavData() {
  try {
    const data = JSON.parse(localStorage.getItem(navKey()))
    return Array.isArray(data) ? data : []
  } catch (e) {
    return []
  }
}

function setNavData(data) {
  try {
    localStorage.setItem(navKey(), JSON.stringify(data || []))
  } catch (e) {
    /* storage full / blocked */
  }
}

// href for one nav item (all types)
function navHref(el) {
  switch (el.type) {
    case "Dashboard":
      return `/app/dashboard-view/${encodeURIComponent(el.link_to)}`
    case "Insights Dashboard":
      return `/insights/public/dashboard/${encodeURIComponent(el.dashboard_link)}`
    case "Report":
      return `/app/query-report/${encodeURIComponent(el.link_to)}`
    default: // DocType, Page
      return `/app/${slug(el.link_to)}`
  }
}

function navLink(el, cls, closeOnClick = false) {
  const target = el.type === "Insights Dashboard" ? ` target="_blank" rel="noopener"` : ""
  const onclick = closeOnClick ? ` onclick="closeFirstPageNav()"` : ""
  return `<a class="${cls}"${onclick} href="${navHref(el)}"${target}>${esc(el.label)}</a>`
}

function rasiinDropdown(label, itemsHtml, cls = "nav-item") {
  const id = `navDropdown${++_dd_counter}`
  return `
    <div class="dropdown ${cls}">
      <a style="color:#fff" class="dropdown-toggle" role="button" tabindex="0" id="${id}"
         data-toggle="dropdown" aria-haspopup="true" aria-expanded="false">${esc(label)}</a>
      <div class="dropdown-menu" aria-labelledby="${id}">${itemsHtml}</div>
    </div>`
}

function profileMenu(cls = "") {
  return rasiinDropdown(
    "My Profile",
    `<button class="dropdown-item" onclick="frappe.ui.toolbar.route_to_user()">My Settings</button>
     <button class="dropdown-item" onclick="frappe.ui.toolbar.clear_cache()">Reload</button>`,
    cls
  )
}

/* ---------- mobile menu open / close ---------- */

function openFirstPageNav() {
  const menu = document.querySelector("[data-menu-first-page]")
  if (menu) menu.classList.add("open-menu")
}

function closeFirstPageNav() {
  const menu = document.querySelector("[data-menu-first-page]")
  if (menu) menu.classList.remove("open-menu")
}

/* ---------- navbar builder ---------- */

function make_cust_nav_bar(navbardata) {
  let navitems = ""
  let moreItems = ""
  let plainReports = ""
  const reportGroups = {}
  let visible = 0

  // desktop
  navbardata.forEach((el) => {
    if (el.type === "Report") {
      const link = navLink(el, "dropdown-item")
      if (el.group) {
        reportGroups[el.group] = (reportGroups[el.group] || "") + link
      } else {
        plainReports += link
      }
      return
    }
    if (visible < NAV_MAX_VISIBLE) {
      navitems += navLink(el, "nav-link nav-item")
    } else {
      moreItems += navLink(el, "dropdown-item")
    }
    visible++
  })

  if (moreItems) navitems += rasiinDropdown("More", moreItems)
  for (const key in reportGroups) navitems += rasiinDropdown(key, reportGroups[key])
  if (plainReports) navitems += rasiinDropdown("Reports", plainReports)

  // mobile
  let mobile_links = ""
  let report_links = ""
  navbardata.forEach((el) => {
    if (el.type === "Report") {
      report_links += navLink(el, "dropdown-item", true)
    } else {
      mobile_links += navLink(el, "companies__title", true)
    }
  })
  if (report_links) mobile_links += rasiinDropdown("Reports", report_links, "")

  const firstName = esc(frappe.boot.user.first_name)

  return `
    <div class="overlay" data-overlay-first-page></div>
    <div class="menu" data-menu-first-page>
      <div class="profile__img__close__nav">
        <div class="menu_profile__image__name"></div>
        <div class="close__navbar__icon" data-first-page-close-nav>
          <i class="fa fa-times"></i>
        </div>
      </div>

      <div class="menu__companies">
        <span class="close_menu" onclick="closeFirstPageNav()">Close</span>
        ${mobile_links}
      </div>

      <div class="menu__profile">
        ${profileMenu("")}
        <button class="btn border border-white text-white" onclick="frappe.app.logout()">Log out</button>
      </div>
    </div>

    <header class="header">
      <div class="logo__navlinks">
        <a class="mylogo nav-link icon" href="/app" data-logo
           onclick="event.preventDefault(); frappe.set_route('')">
          <i class="fa fa-home"></i>
        </a>
        ${navitems}
      </div>

      <div class="profile__image__name mr-3">
        <span class="nav-link nav-item">${firstName}</span>
        <button class="ml-3 mr-5 btn nav-link nav-item" onclick="frappe.app.logout()">Logout</button>
        ${profileMenu("nav-item")}
      </div>

      <div class="open-navbarbtn" data-first-page-open-nav onclick="openFirstPageNav()">
        <i class="fa fa-bars"></i>
      </div>
    </header>`
}

// Frappe sticks .page-head at top: var(--navbar-height) (default 60px).
// Our custom navbar is shorter, which pushed .page-head down and covered the
// first row of every form. Set the variable to the navbar's real height.
let _navH = 0
function syncNavbarHeight() {
  const header = document.querySelector("header")
  if (!header) return
  const h = Math.ceil(header.getBoundingClientRect().height)
  if (h > 0 && h !== _navH) {
    _navH = h
    document.documentElement.style.setProperty("--navbar-height", h + "px")
  }
}
window.addEventListener("resize", frappe.utils.throttle(syncNavbarHeight, 250))

let _navSig = ""
function make_header_nav(data) {
  if (!(frappe.boot && frappe.boot.home_page !== "setup-wizard")) return
  // Every doctype / page creates a Page. Rebuilding the same navbar HTML each time
  // is wasted work, so only rebuild when the menu data actually changed.
  const sig = frappe.session.user + "|" + JSON.stringify(data || [])
  const $sec = $(".header_sec")
  if (sig === _navSig && $sec.children().length) return
  $(make_cust_nav_bar(data)).prependTo($sec.empty())
  _navSig = sig
  syncNavbarHeight()
}

/* ---------- notifications ---------- */

function get_notification() {
  // Disabled on purpose: it sent a request on EVERY page and nothing used the result
  // (and the doctype name "Nofication" looks like a typo). Re-enable only when a
  // badge/list actually consumes the data, and call it from one place.
}

function setup_notifications() {
  if (frappe.boot.desk_settings.notifications && frappe.session.user !== "Guest") {
    const notifications = new frappe.ui.Notifications()
    notifications.make()
  }
}

/* ---------- show / hide header depending on route (replaces reload) ---------- */

// Uses a body class + CSS instead of jQuery .toggle(), so NO inline
// styles are ever written onto .page-head / .header_sec on form pages.
if (!document.getElementById("rasiin-home-style")) {
  const st = document.createElement("style")
  st.id = "rasiin-home-style"
  st.textContent =
    "body.rasiin-home-route .page-head, body.rasiin-home-route .header_sec { display: none !important; }"
  document.head.appendChild(st)
}

$(document).on("page-change", () => {
  const route = frappe.get_route()
  const is_home = !route[0] || route[0] === "Workspaces" // adjust to your home route
  $("body").toggleClass("rasiin-home-route", is_home)
  requestAnimationFrame(syncNavbarHeight) // after the header is visible again
})

/* ==========================================================
   frappe.ui.Page override
   ========================================================== */

frappe.ui.Page = class Page {
  constructor(opts) {
    $.extend(this, opts)
    this.set_document_title = true
    this.buttons = {}
    this.fields_dict = {}
    this.views = {}

    this.make()
    const navbardata = getNavData()

    frappe.ui.pages[frappe.get_route_str()] = this

    if (this.title !== "Workspace") {
      // bind the realtime listener only once, not on every Page instance
      if (!window.__newNoticeBound) {
        window.__newNoticeBound = true
        frappe.realtime.on("new_notice", () => {
          frappe.show_alert("New Notification", 10)
        })
      }
      make_header_nav(navbardata)
    }
  }

  make() {
    this.wrapper = $(this.parent)
    this.add_main_section()
    this.setup_scroll_handler()
    this.setup_sidebar_toggle()
  }

  setup_scroll_handler() {
    // Page is created for every route; adding a new window scroll listener each
    // time made scrolling slower the longer the app stayed open. Bind once.
    if (window.__rasiinScrollBound) return
    window.__rasiinScrollBound = true

    let last_scroll = 0
    let hidden = null
    window.addEventListener(
      "scroll",
      frappe.utils.throttle(() => {
        const current_scroll = document.documentElement.scrollTop
        $(".page-head").toggleClass("drop-shadow", !!current_scroll)
        const hide = current_scroll > 0 && last_scroll <= current_scroll
        if (hide !== hidden) {
          hidden = hide
          $(".page-head").css("top", hide ? "-15px" : "var(--navbar-height)")
        }
        last_scroll = current_scroll
      }, 100),
      { passive: true }
    )
  }

  get_empty_state(title, message, primary_action) {
    return $(`<div class="page-card-container">
      <div class="page-card">
        <div class="page-card-head">
          <span class="indicator blue">${title}</span>
        </div>
        <p>${message}</p>
        <div><button class="btn btn-primary btn-sm">${primary_action}</button></div>
      </div>
    </div>`)
  }

  load_lib(callback) {
    frappe.require(this.required_libs, callback)
  }

  add_main_section() {
    $(frappe.render_template("page", {})).appendTo(this.wrapper)
    if (this.single_column) {
      this.add_view(
        "main",
        `<div class="row layout-main">
          <div class="col-md-12 layout-main-section-wrapper">
            <div class="layout-main-section"></div>
          </div>
        </div>`
      )
    } else {
      this.add_view(
        "main",
        `<div class="row layout-main">
          <div class="col-lg-2 layout-side-section mt-5 hidden-xs"></div>
          <div class="col layout-main-section-wrapper">
            <div class="layout-main-section"></div>
          </div>
          <div class="btn-group-fab" role="group" aria-label="FAB Menu"></div>
        </div>`
      )
    }
    this.setup_page()
  }

  setup_page() {
    this.$title_area = this.wrapper.find(".title-area")
    this.$sub_title_area = this.wrapper.find("h6")

    if (this.title) this.set_title(this.title)
    if (this.icon) this.get_main_icon(this.icon)

    this.body = this.main = this.wrapper.find(".layout-main-section")
    this.container = this.wrapper.find(".page-body")
    this.sidebar = this.wrapper.find(".layout-side-section")
    this.footer = this.wrapper.find(".layout-footer")
    this.indicator = this.wrapper.find(".indicator-pill")

    this.page_actions = this.wrapper.find(".page-actions")

    this.btn_primary = this.page_actions.find(".primary-action")
    this.btn_secondary = this.page_actions.find(".btn-secondary")

    this.menu = this.page_actions.find(".menu-btn-group .dropdown-menu")
    this.menu_btn_group = this.page_actions.find(".menu-btn-group")

    this.actions = this.page_actions.find(".actions-btn-group .dropdown-menu")
    this.actions_btn_group = this.page_actions.find(".actions-btn-group")

    this.standard_actions = this.page_actions.find(".standard-actions")
    this.custom_actions = this.page_actions.find(".custom-actions")

    this.page_form = $('<div class="page-form row hide"></div>').prependTo(this.main)
    this.inner_toolbar = this.custom_actions
    this.icon_group = this.page_actions.find(".page-icon-group")

    if (this.make_page) this.make_page()

    this.card_layout && this.main.addClass("frappe-card")

    // keyboard shortcuts
    const menu_btn = this.menu_btn_group.find("button")
    menu_btn.attr("title", __("Menu")).tooltip({ delay: { show: 600, hide: 100 } })
    frappe.ui.keys
      .get_shortcut_group(this.page_actions[0])
      .add(menu_btn, menu_btn.find(".menu-btn-group-label"))

    const action_btn = this.actions_btn_group.find("button")
    frappe.ui.keys
      .get_shortcut_group(this.page_actions[0])
      .add(action_btn, action_btn.find(".actions-btn-group-label"))
  }

  setup_sidebar_toggle() {
    const sidebar_toggle = $(".page-head").find(".sidebar-toggle-btn")
    const sidebar_wrapper = this.wrapper.find(".layout-side-section")
    if (this.disable_sidebar_toggle || !sidebar_wrapper.length) {
      sidebar_toggle.remove()
    } else {
      sidebar_toggle.attr("title", __("Toggle Sidebar")).tooltip({
        delay: { show: 600, hide: 100 },
        trigger: "hover",
      })
      sidebar_toggle.click(() => {
        if (frappe.utils.is_xs() || frappe.utils.is_sm()) {
          this.setup_overlay_sidebar()
        } else {
          sidebar_wrapper.toggle()
        }
        $(document.body).trigger("toggleSidebar")
        this.update_sidebar_icon()
      })
    }
  }

  setup_overlay_sidebar() {
    const overlay_sidebar = this.sidebar.find(".overlay-sidebar").addClass("opened")
    $('<div class="close-sidebar">').hide().appendTo(this.sidebar).fadeIn()
    const scroll_container = $("html").css("overflow-y", "hidden")

    const close_sidebar = () => {
      scroll_container.css("overflow-y", "")
      this.sidebar.find("div.close-sidebar").fadeOut(() => {
        overlay_sidebar.removeClass("opened").find(".dropdown-toggle").removeClass("text-muted")
      })
    }

    this.sidebar.find(".close-sidebar").on("click", close_sidebar)
    this.sidebar.on("click", "button:not(.dropdown-toggle)", close_sidebar)
  }

  update_sidebar_icon() {
    const sidebar_toggle = $(".page-head").find(".sidebar-toggle-btn")
    const sidebar_toggle_icon = sidebar_toggle.find(".sidebar-toggle-icon")
    const sidebar_wrapper = this.wrapper.find(".layout-side-section")
    const is_sidebar_visible = $(sidebar_wrapper).is(":visible")
    sidebar_toggle_icon.html(
      frappe.utils.icon(is_sidebar_visible ? "sidebar-collapse" : "sidebar-expand", "md")
    )
  }

  set_indicator(label, color) {
    this.clear_indicator().removeClass("hide").html(`<span>${label}</span>`).addClass(color)
  }

  add_action_icon(icon, click, css_class = "", tooltip_label) {
    const button = $(`
      <button class="text-muted btn btn-default ${css_class} icon-btn">
        ${frappe.utils.icon(icon)}
      </button>`)

    button.appendTo(this.icon_group.removeClass("hide"))
    button.click(click)
    button
      .attr("title", __(tooltip_label || frappe.unscrub(icon)))
      .tooltip({ delay: { show: 600, hide: 100 }, trigger: "hover" })

    return button
  }

  clear_indicator() {
    return this.indicator.removeClass().addClass("indicator-pill whitespace-nowrap hide")
  }

  get_icon_label(icon, label) {
    let icon_name = icon
    let size = "xs"
    if (typeof icon === "object") {
      icon_name = icon.icon
      size = icon.size || "xs"
    }
    return `${icon ? frappe.utils.icon(icon_name, size) : ""} <span class="hidden-xs"> ${__(label)} </span>`
  }

  set_action(btn, opts) {
    const me = this
    if (opts.icon) opts.label = this.get_icon_label(opts.icon, opts.label)

    this.clear_action_of(btn)

    btn
      .removeClass("hide")
      .prop("disabled", false)
      .html(opts.label)
      .on("click", function () {
        const response = opts.click.apply(this, [btn])
        me.btn_disable_enable(btn, response)
      })

    if (opts.working_label) btn.attr("data-working-label", opts.working_label)

    const text_span = btn.find("span")
    frappe.ui.keys.get_shortcut_group(this).add(btn, text_span.length ? text_span : btn)
  }

  set_primary_action(label, click, icon, working_label) {
    this.set_action(this.btn_primary, { label, click, icon, working_label })
    return this.btn_primary
  }

  set_secondary_action(label, click, icon, working_label) {
    this.set_action(this.btn_secondary, { label, click, icon, working_label })
    return this.btn_secondary
  }

  clear_action_of(btn) {
    btn.addClass("hide").unbind("click").removeAttr("data-working-label")
  }

  clear_primary_action() {
    this.clear_action_of(this.btn_primary)
  }

  clear_secondary_action() {
    this.clear_action_of(this.btn_secondary)
  }

  clear_actions() {
    this.clear_primary_action()
    this.clear_secondary_action()
  }

  clear_custom_actions() {
    this.custom_actions.addClass("hide").empty()
  }

  clear_icons() {
    this.icon_group.addClass("hide").empty()
  }

  //--- Menu --//

  add_menu_item(label, click, standard, shortcut) {
    return this.add_dropdown_item({ label, click, standard, parent: this.menu, shortcut })
  }

  add_custom_menu_item(parent, label, click, standard, shortcut, icon = null) {
    return this.add_dropdown_item({ label, click, standard, parent, shortcut, icon })
  }

  clear_menu() {
    this.clear_btn_group(this.menu)
  }

  show_menu() {
    this.menu_btn_group.removeClass("hide")
  }

  hide_menu() {
    this.menu_btn_group.addClass("hide")
  }

  show_icon_group() {
    this.icon_group.removeClass("hide")
  }

  hide_icon_group() {
    this.icon_group.addClass("hide")
  }

  //--- Actions Menu--//

  show_actions_menu() {
    this.actions_btn_group.removeClass("hide")
  }

  hide_actions_menu() {
    this.actions_btn_group.addClass("hide")
  }

  add_action_item(label, click, standard) {
    return this.add_dropdown_item({ label, click, standard, parent: this.actions })
  }

  add_actions_menu_item(label, click, standard, shortcut) {
    return this.add_dropdown_item({
      label,
      click,
      standard,
      shortcut,
      parent: this.actions,
      show_parent: false,
    })
  }

  clear_actions_menu() {
    this.clear_btn_group(this.actions)
  }

  //-- Generic --//

  add_dropdown_item({ label, click, standard, parent, shortcut, show_parent = true, icon = null }) {
    if (show_parent) parent.parent().removeClass("hide")

    let $link = this.is_in_group_button_dropdown(parent, "li > a.grey-link > span", label)
    if ($link) return $link

    let $li
    let $icon = ``

    if (icon) {
      $icon = `<span class="menu-item-icon">${frappe.utils.icon(icon)}</span>`
    }

    if (shortcut) {
      const shortcut_obj = this.prepare_shortcut_obj(shortcut, click, label)
      $li = $(`
        <li>
          <a class="grey-link dropdown-item" href="#" onClick="return false;">
            ${$icon}
            <span class="menu-item-label">${label}</span>
            <kbd class="pull-right"><span>${shortcut_obj.shortcut_label}</span></kbd>
          </a>
        </li>`)
      frappe.ui.keys.add_shortcut(shortcut_obj)
    } else {
      $li = $(`
        <li>
          <a class="grey-link dropdown-item" href="#" onClick="return false;">
            ${$icon}
            <span class="menu-item-label">${label}</span>
          </a>
        </li>`)
    }

    $link = $li.find("a").on("click", click)

    if (standard) {
      $li.appendTo(parent)
    } else {
      this.divider = parent.find(".dropdown-divider")
      if (!this.divider.length) {
        this.divider = $('<li class="dropdown-divider user-action"></li>').prependTo(parent)
      }
      $li.addClass("user-action").insertBefore(this.divider)
    }

    frappe.ui.keys.get_shortcut_group(parent.get(0)).add($link, $link.find(".menu-item-label"))

    return $link
  }

  prepare_shortcut_obj(shortcut, click, label) {
    let shortcut_obj
    if (typeof shortcut === "string") {
      shortcut_obj = { shortcut }
    } else {
      shortcut_obj = shortcut
    }
    if (frappe.utils.is_mac()) {
      shortcut_obj.shortcut_label = shortcut_obj.shortcut.replace("Ctrl", "⌘")
    } else {
      shortcut_obj.shortcut_label = shortcut_obj.shortcut
    }
    shortcut_obj.shortcut = shortcut_obj.shortcut.toLowerCase()
    if (!shortcut_obj.action) shortcut_obj.action = click
    if (!shortcut_obj.description) shortcut_obj.description = label
    shortcut_obj.page = this
    return shortcut_obj
  }

  is_in_group_button_dropdown(parent, selector, label) {
    if (!selector) selector = "li"
    if (!label || !parent) return false

    const item_selector = `${selector}[data-label="${encodeURIComponent(label)}"]`
    const existing_items = $(parent).find(item_selector)
    return existing_items?.length > 0 && existing_items
  }

  clear_btn_group(parent) {
    parent.empty()
    parent.parent().addClass("hide")
  }

  add_divider() {
    return $('<li class="dropdown-divider"></li>').appendTo(this.menu)
  }

  get_or_add_inner_group_button(label) {
    let $group = this.inner_toolbar.find(
      `.inner-group-button[data-label="${encodeURIComponent(label)}"]`
    )
    if (!$group.length) {
      $group = $(
        `<div class="inner-group-button" data-label="${encodeURIComponent(label)}">
          <button type="button" class="btn btn-default ellipsis" data-toggle="dropdown" aria-haspopup="true" aria-expanded="false">
            ${label}
            ${frappe.utils.icon("select", "xs")}
          </button>
          <div role="menu" class="dropdown-menu"></div>
        </div>`
      ).appendTo(this.inner_toolbar)
    }
    return $group
  }

  get_inner_group_button(label) {
    return this.inner_toolbar.find(`.inner-group-button[data-label="${encodeURIComponent(label)}"]`)
  }

  set_inner_btn_group_as_primary(label) {
    this.get_or_add_inner_group_button(label)
      .find("button")
      .removeClass("btn-default")
      .addClass("btn-primary")
  }

  btn_disable_enable(btn, response) {
    if (response && response.then) {
      btn.prop("disabled", true)
      response.then(() => btn.prop("disabled", false))
    } else if (response && response.always) {
      btn.prop("disabled", true)
      response.always(() => btn.prop("disabled", false))
    }
  }

  add_inner_button(label, action, group, type = "default") {
    const me = this
    const _action = function () {
      const btn = $(this)
      const response = action()
      me.btn_disable_enable(btn, response)
    }
    if (group) {
      const $group = this.get_or_add_inner_group_button(group)
      $(this.inner_toolbar).removeClass("hide")

      if (!this.is_in_group_button_dropdown($group.find(".dropdown-menu"), "a", label)) {
        return $(
          `<a class="dropdown-item" href="#" onclick="return false;" data-label="${encodeURIComponent(label)}">${label}</a>`
        )
          .on("click", _action)
          .appendTo($group.find(".dropdown-menu"))
      }
    } else {
      let button = this.inner_toolbar.find(`button[data-label="${encodeURIComponent(label)}"]`)
      if (button.length == 0) {
        button = $(`<button data-label="${encodeURIComponent(label)}" class="btn btn-${type} ellipsis">
          ${__(label)}
        </button>`)
        button.on("click", _action)
        button.appendTo(this.inner_toolbar.removeClass("hide"))
      }
      return button
    }
  }

  remove_inner_button(label, group) {
    if (typeof label === "string") label = [label]
    label = label.map((l) => __(l))

    if (group) {
      const $group = this.get_inner_group_button(__(group))
      if ($group.length) {
        $group.find(`.dropdown-item[data-label="${encodeURIComponent(label)}"]`).remove()
      }
      if ($group.find(".dropdown-item").length === 0) $group.remove()
    } else {
      this.inner_toolbar.find(`button[data-label="${encodeURIComponent(label)}"]`).remove()
    }
  }

  change_inner_button_type(label, group, type) {
    let btn
    if (group) {
      const $group = this.get_inner_group_button(__(group))
      if ($group.length) {
        btn = $group.find(`.dropdown-item[data-label="${encodeURIComponent(label)}"]`)
      }
    } else {
      btn = this.inner_toolbar.find(`button[data-label="${encodeURIComponent(label)}"]`)
    }
    if (btn) btn.removeClass().addClass(`btn btn-${type} ellipsis`)
  }

  add_inner_message(message) {
    const $message = $(`<span class='inner-page-message text-muted small'>${message}</span>`)
    this.inner_toolbar.find(".inner-page-message").remove()
    this.inner_toolbar.removeClass("hide").prepend($message)
    return $message
  }

  clear_inner_toolbar() {
    this.inner_toolbar.empty().addClass("hide")
  }

  //-- Sidebar --//

  add_sidebar_item(label, action, insert_after, prepend) {
    const parent = this.sidebar.find(".sidebar-menu.standard-actions")
    const li = $("<li>")
    const link = $("<a>").html(label).on("click", action).appendTo(li)

    if (insert_after) {
      li.insertAfter(parent.find(insert_after))
    } else if (prepend) {
      li.prependTo(parent)
    } else {
      li.appendTo(parent)
    }
    return link
  }

  clear_user_actions() {
    this.menu.find(".user-action").remove()
  }

  // page::title
  get_title_area() {
    return this.$title_area
  }

  set_title(title, icon = null, strip = true, tab_title = "") {
    if (!title) title = ""
    if (strip) title = strip_html(title)
    this.title = title
    frappe.utils.set_title(tab_title || title)
    if (icon) title = `${frappe.utils.icon(icon)} ${title}`
    const title_wrapper = this.$title_area.find(".title-text")
    title_wrapper.html(title)
    title_wrapper.attr("title", this.title)
  }

  set_title_sub(txt) {
    this.$sub_title_area.html(txt).toggleClass("hide", !txt)
  }

  get_main_icon(icon) {
    return this.$title_area
      .find(".title-icon")
      .html('<i class="' + icon + ' fa-fw"></i> ')
      .toggle(true)
  }

  add_help_button(txt) {}

  add_button(label, click, opts) {
    if (!opts) opts = {}
    const button = $(`<button
      class="btn ${opts.btn_class || "btn-default"} ${opts.btn_size || "btn-sm"} ellipsis">
        ${opts.icon ? frappe.utils.icon(opts.icon) : ""}
        ${label}
    </button>`)
    const menu_item = this.add_menu_item(label, click, false)
    menu_item.parent().addClass("hidden-xl")

    button.appendTo(this.custom_actions)
    button.on("click", click)
    this.custom_actions.removeClass("hide")

    return button
  }

  add_custom_button_group(label, icon, parent) {
    let dropdown_label = `<span class="hidden-xs">
      <span class="custom-btn-group-label">${__(label)}</span>
      ${frappe.utils.icon("select", "xs")}
    </span>`

    if (icon) {
      dropdown_label = `<span class="hidden-xs">
        ${frappe.utils.icon(icon)}
        <span class="custom-btn-group-label">${__(label)}</span>
        ${frappe.utils.icon("select", "xs")}
      </span>
      <span class="visible-xs">${frappe.utils.icon(icon)}</span>`
    }

    const custom_btn_group = $(`
      <div class="custom-btn-group">
        <button type="button" class="btn btn-default btn-sm ellipsis" data-toggle="dropdown" aria-expanded="false">
          ${dropdown_label}
        </button>
        <ul class="dropdown-menu" role="menu"></ul>
      </div>`)

    if (!parent) parent = this.custom_actions
    parent.removeClass("hide").append(custom_btn_group)

    return custom_btn_group.find(".dropdown-menu")
  }

  add_dropdown_button(parent, label, click, icon) {
    frappe.ui.toolbar.add_dropdown_button(parent, label, click, icon)
  }

  // page::form
  add_label(label) {
    this.show_form()
    return $("<label class='col-md-1 page-only-label'>" + label + " </label>").appendTo(this.page_form)
  }
  add_select(label, options) {
    const field = this.add_field({ label: label, fieldtype: "Select" })
    return field.$wrapper.find("select").empty().add_options(options)
  }
  add_data(label) {
    const field = this.add_field({ label: label, fieldtype: "Data" })
    return field.$wrapper.find("input").attr("placeholder", label)
  }
  add_date(label, date) {
    const field = this.add_field({ label: label, fieldtype: "Date", default: date })
    return field.$wrapper.find("input").attr("placeholder", label)
  }
  add_check(label) {
    return $("<div class='checkbox'><label><input type='checkbox'>" + label + "</label></div>")
      .appendTo(this.page_form)
      .find("input")
  }
  add_break() {
    this.page_form.append('<div class="clearfix invisible-xs"></div>')
  }
  add_field(df, parent) {
    this.show_form()

    if (!df.placeholder) df.placeholder = df.label
    df.input_class = "input-xs"

    const f = frappe.ui.form.make_control({
      df: df,
      parent: parent || this.page_form,
      only_input: df.fieldtype == "Check" ? false : true,
    })
    f.refresh()
    $(f.wrapper)
      .addClass("col-md-2")
      .attr("title", __(df.label))
      .tooltip({ delay: { show: 600, hide: 100 }, trigger: "hover" })

    if (df.fieldtype == "HTML") return

    if (!f.$input) f.make_input()

    f.$input.attr("placeholder", __(df.label))

    if (df.fieldtype === "Check") {
      $(f.wrapper).find(":first-child").removeClass("col-md-offset-4 col-md-8")
    }

    if (df.fieldtype == "Button") {
      $(f.wrapper).find(".page-control-label").html("&nbsp;")
      f.$input.addClass("btn-xs").css({ width: "100%", "margin-top": "-1px" })
    }

    if (df["default"]) f.set_input(df["default"])
    this.fields_dict[df.fieldname || df.label] = f
    return f
  }
  clear_fields() {
    this.page_form.empty()
  }
  show_form() {
    this.page_form.removeClass("hide")
  }
  hide_form() {
    this.page_form.addClass("hide")
  }
  get_form_values() {
    const values = {}
    for (const fieldname in this.fields_dict) {
      values[fieldname] = this.fields_dict[fieldname].get_value()
    }
    return values
  }
  add_view(name, html) {
    let element = html
    if (typeof html === "string") element = $(html)
    this.views[name] = element.appendTo($(this.wrapper).find(".page-content"))
    if (!this.current_view) {
      this.current_view = this.views[name]
    } else {
      this.views[name].toggle(false)
    }
    return this.views[name]
  }
  set_view(name) {
    if (this.current_view_name === name) return
    this.current_view && this.current_view.toggle(false)
    this.current_view = this.views[name]

    this.previous_view_name = this.current_view_name
    this.current_view_name = name

    this.views[name].toggle(true)

    this.wrapper.trigger("view-change")
  }
}

/* ==========================================================
   frappe.Application override
   ========================================================== */

frappe.Application = class extends frappe.Application {
  constructor() {
    super()
    this.make()
  }

  make() {}

  make_nav_bar() {
    $('<div class = "header_sec"> </div>').appendTo("header")
  }
}

/* ==========================================================
   Home workspace (no reload needed)
   ========================================================== */

// The home template may contain inline <script> blocks. jQuery runs them in the
// GLOBAL scope, so without a page reload every visit to Home re-declares the same
// top-level const/let ("Identifier 'x' has already been declared").
// Fix: take those scripts out of the HTML and run each one inside its own
// function scope. Top-level functions / function-valued consts are also exposed on
// window so inline onclick="..." handlers in the template keep working.
function splitTemplateScripts(html) {
  const scripts = []
  const cleaned = String(html).replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (m, attrs, code) => {
      if (/\bsrc\s*=/i.test(attrs)) return m // external script: leave it alone
      scripts.push(code)
      return ""
    }
  )
  return { html: cleaned, scripts }
}

function runIsolatedScript(code) {
  const names = []
  code.replace(/^\s*(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm, (m, n) => names.push(n))
  code.replace(
    /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/gm,
    (m, n) => names.push(n)
  )
  const exportsCode = names
    .map((n) => `try { window.${n} = ${n} } catch (e) {}`)
    .join("\n")
  try {
    new Function(code + "\n" + exportsCode)()
  } catch (e) {
    console.error("Home template script error:", e)
  }
}

// where to go when a home tile is clicked
function goToFirstShortcut(first) {
  if (first.type === "Insights Dashboard") {
    // outside /app, so a normal navigation is required
    window.location.href = navHref(first)
  } else {
    frappe.set_route(navHref(first))
  }
}

const HOME_FRESH_MS = 60 * 1000 // reuse the cached template without asking the server
const HOME_DOC_TTL_MS = 5 * 60 * 1000
const _homeDocs = new Map()

function getHomeDoc(name) {
  const hit = _homeDocs.get(name)
  if (hit && Date.now() - hit.t < HOME_DOC_TTL_MS) return Promise.resolve(hit.doc)
  return frappe.db.get_doc("Home Page", name).then((doc) => {
    _homeDocs.set(name, { doc, t: Date.now() })
    return doc
  })
}

function tileName(el) {
  // works with the new template (data-name) and the old one (id)
  return $(el).attr("data-name") || $(el).attr("id")
}

function onHomeTileClick() {
  const name = tileName(this)
  if (!name) {
    console.error("Home tile has no data-name / id", this)
    return
  }
  getHomeDoc(name)
    .then((doc) => {
      const shortcuts = doc.home_shortcut || []
      if (!shortcuts.length) {
        frappe.show_alert({ message: __("No shortcuts configured"), indicator: "orange" })
        return
      }
      setNavData(shortcuts)
      make_header_nav(shortcuts)
      goToFirstShortcut(shortcuts[0])
    })
    .catch((err) => {
      console.error(err)
      frappe.show_alert({ message: __("Could not open this app"), indicator: "red" })
    })
}

function onHomeTilePrefetch() {
  const name = tileName(this)
  if (name) getHomeDoc(name).catch(() => {}) // warm the cache so the click is instant
}

frappe.views.Workspace = class customWorkspace {
  constructor(wrapper) {
    this.wrapper = $(wrapper)
    this.page = wrapper.page
    this.title = "Home"
  }

  render(body) {
    const home_p = this.wrapper.empty()
    const parts = splitTemplateScripts(frappe.render_template(body))
    $(parts.html).appendTo(home_p)
    parts.scripts.forEach(runIsolatedScript) // after the HTML exists in the DOM
    home_p
      .find(".app_btn")
      .on("click", onHomeTileClick)
      .on("mouseenter focus", onHomeTilePrefetch)
  }

  show() {
    // header visibility is handled by the "page-change" listener above

    if (frappe.Chat) {
      try {
        if (!window.frappe_chat_instance) {
          window.frappe_chat_instance = new frappe.Chat()
        } else {
          window.frappe_chat_instance.setup_events() // re-attach to the new header icon
        }
      } catch (e) {
        console.error("Failed to initialize or re-bind Frappe Chat:", e)
      }
    }

    // Going Home used to wait for a server call every time. Now: show the cached
    // template immediately, and only ask the server again if it is older than 1 min.
    const cached = window.__rasiinHomeTemplate
    if (cached) {
      this.render(cached.body)
      if (Date.now() - cached.t < HOME_FRESH_MS) return
    } else {
      this.wrapper.empty()
    }

    frappe.call({
      method: "rasiin_design.api.template.app_page",
      callback: (r) => {
        const body = r.message && r.message[0]
        if (!body) return
        const changed = !cached || cached.body !== body
        window.__rasiinHomeTemplate = { body, t: Date.now() }
        if (changed) this.render(body) // no flicker when nothing changed
      },
    })
  }

  prepare_container() {}
}