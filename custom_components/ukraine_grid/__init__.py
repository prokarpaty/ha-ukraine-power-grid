from datetime import timedelta
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator
from . import provider
import logging

async def async_setup_entry(hass, entry):
    async def update():
        return await hass.async_add_executor_job(provider.schedule, entry.data["region"], entry.data["operator"], entry.data["group"])
    coordinator = DataUpdateCoordinator(hass, logging.getLogger(__name__), name="Ukraine grid", update_method=update, update_interval=timedelta(minutes=5))
    await coordinator.async_config_entry_first_refresh()
    hass.data.setdefault("ukraine_grid", {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, ["sensor"])
    return True

async def async_unload_entry(hass, entry):
    if await hass.config_entries.async_unload_platforms(entry, ["sensor"]):
        hass.data["ukraine_grid"].pop(entry.entry_id)
        return True
    return False
