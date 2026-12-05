import voluptuous as vol
from homeassistant import config_entries
from . import provider

class GridFlow(config_entries.ConfigFlow, domain="ukraine_grid"):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if user_input:
            self.region = user_input["region"]
            return await self.async_step_operator()
        return self.async_show_form(step_id="user", data_schema=vol.Schema({vol.Required("region"): vol.In({r[0]: r[2] for r in provider.REGIONS})}))

    async def async_step_operator(self, user_input=None):
        ops = await self.hass.async_add_executor_job(provider.operators, self.region)
        self.ops = {o["id"]: o for o in ops["operators"]}
        if not self.ops:
            return self.async_abort(reason="unavailable")
        if user_input and user_input["operator"] in self.ops:
            self.operator = user_input["operator"]
            return await self.async_step_group()
        return self.async_show_form(step_id="operator", data_schema=vol.Schema({vol.Required("operator"): vol.In({k:v["name"] for k,v in self.ops.items()})}))

    async def async_step_group(self, user_input=None):
        if user_input:
            group = user_input["group"]
            if provider.SAFE.fullmatch(group):
                await self.async_set_unique_id(f"{self.region}:{self.operator}:{group}")
                self._abort_if_unique_id_configured()
                return self.async_create_entry(title=f"{self.region} {self.operator} {group}", data={"region":self.region,"operator":self.operator,"group":group})
        queues = self.ops[self.operator]["queues"]
        return self.async_show_form(step_id="group", data_schema=vol.Schema({vol.Required("group"): vol.In(queues) if queues else str}))
